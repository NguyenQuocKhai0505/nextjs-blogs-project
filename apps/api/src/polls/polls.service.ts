import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import { PrismaService } from "../prisma/prisma.service.js"
import { ChatService } from "../chat/chat.service.js"
import { ChatEvents } from "../chat/chat.events.js"

type PollRow = {
  id: number
  question: string
  endsAt: Date | null
  postId: number | null
  commentId: number | null
  storyId: number | null
  messageId: number | null
  options: { id: number; text: string; voteCount: number }[]
}

@Injectable()
export class PollsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly chatEvents: ChatEvents
  ) {}

  /**
   * Loads a poll and enforces the visibility rules of whatever it is attached to.
   * Unreachable polls answer 404 so their existence isn't leaked.
   */
  private async loadAccessible(pollId: number, viewerId?: string) {
    const poll = await this.prisma.poll.findUnique({
      where: { id: pollId },
      select: {
        id: true,
        question: true,
        endsAt: true,
        postId: true,
        commentId: true,
        storyId: true,
        messageId: true,
        story: { select: { expiresAt: true } },
        message: { select: { conversationId: true, revokedAt: true } },
        options: {
          orderBy: { position: "asc" },
          select: { id: true, text: true, voteCount: true },
        },
      },
    })
    if (!poll) throw new NotFoundException("Poll not found")

    if (poll.story && poll.story.expiresAt <= new Date()) {
      throw new NotFoundException("Poll not found")
    }

    if (poll.message) {
      if (!viewerId || poll.message.revokedAt) throw new NotFoundException("Poll not found")
      await this.chat.assertCanAccessConversation(viewerId, poll.message.conversationId)
    }

    return poll
  }

  private toState(poll: PollRow, myOptionId: number | null) {
    return {
      id: poll.id,
      question: poll.question,
      endsAt: poll.endsAt,
      isClosed: poll.endsAt != null && poll.endsAt <= new Date(),
      totalVotes: poll.options.reduce((sum, o) => sum + o.voteCount, 0),
      options: poll.options,
      myOptionId,
      target: poll.postId
        ? ("post" as const)
        : poll.commentId
          ? ("comment" as const)
          : poll.storyId
            ? ("story" as const)
            : ("message" as const),
    }
  }

  private async myOptionId(pollId: number, viewerId?: string) {
    if (!viewerId) return null
    const vote = await this.prisma.pollVote.findUnique({
      where: { pollId_userId: { pollId, userId: viewerId } },
      select: { optionId: true },
    })
    return vote?.optionId ?? null
  }

  async getPoll(pollId: number, viewerId?: string) {
    const poll = await this.loadAccessible(pollId, viewerId)
    return this.toState(poll, await this.myOptionId(poll.id, viewerId))
  }

  private assertOpen(poll: { endsAt: Date | null }) {
    if (poll.endsAt && poll.endsAt <= new Date()) {
      throw new BadRequestException("This poll has ended")
    }
  }

  async vote(pollId: number, userId: string, optionId: number) {
    const poll = await this.loadAccessible(pollId, userId)
    this.assertOpen(poll)
    if (!poll.options.some((o) => o.id === optionId)) {
      throw new BadRequestException("Invalid option")
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const existing = await tx.pollVote.findUnique({
          where: { pollId_userId: { pollId: poll.id, userId } },
          select: { id: true, optionId: true },
        })
        if (existing?.optionId === optionId) return

        if (existing) {
          // Conditional move: a concurrent request that already changed this vote makes count 0.
          const moved = await tx.pollVote.updateMany({
            where: { id: existing.id, optionId: existing.optionId },
            data: { optionId },
          })
          if (moved.count === 0) return
          await tx.pollOption.update({
            where: { id: existing.optionId },
            data: { voteCount: { decrement: 1 } },
          })
        } else {
          await tx.pollVote.create({ data: { pollId: poll.id, optionId, userId } })
        }

        await tx.pollOption.update({
          where: { id: optionId },
          data: { voteCount: { increment: 1 } },
        })
      })
    } catch (err) {
      // Two simultaneous first votes: the unique (poll_id, user_id) index rejects the second.
      if ((err as { code?: string }).code !== "P2002") throw err
    }

    return this.afterWrite(poll, userId)
  }

  async unvote(pollId: number, userId: string) {
    const poll = await this.loadAccessible(pollId, userId)
    this.assertOpen(poll)

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.pollVote.findUnique({
        where: { pollId_userId: { pollId: poll.id, userId } },
        select: { id: true, optionId: true },
      })
      if (!existing) return

      const removed = await tx.pollVote.deleteMany({
        where: { id: existing.id, optionId: existing.optionId },
      })
      if (removed.count === 0) return

      await tx.pollOption.update({
        where: { id: existing.optionId },
        data: { voteCount: { decrement: 1 } },
      })
    })

    return this.afterWrite(poll, userId)
  }

  /** Re-reads counts, pushes them to chat members in realtime, and returns the caller's view. */
  private async afterWrite(
    poll: PollRow & { message: { conversationId: number } | null },
    userId: string
  ) {
    const options = await this.prisma.pollOption.findMany({
      where: { pollId: poll.id },
      orderBy: { position: "asc" },
      select: { id: true, text: true, voteCount: true },
    })
    const fresh = { ...poll, options }

    if (poll.message) {
      this.chatEvents.pollUpdated(poll.message.conversationId, {
        messageId: poll.messageId,
        poll: this.toState(fresh, null),
      })
    }

    return this.toState(fresh, await this.myOptionId(poll.id, userId))
  }
}
