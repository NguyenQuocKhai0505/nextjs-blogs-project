import { BadRequestException } from "@nestjs/common"
import type { CreatePollDto } from "./dto/create-poll.dto.js"

const POLL_MIN_DURATION_MS = 5 * 60 * 1000
const POLL_MAX_DURATION_MS = 7 * 24 * 60 * 60 * 1000

export function parsePollEndsAt(raw?: string): Date | null {
  if (!raw) return null
  const endsAt = new Date(raw)
  const ms = endsAt.getTime() - Date.now()
  if (Number.isNaN(ms) || ms < POLL_MIN_DURATION_MS || ms > POLL_MAX_DURATION_MS) {
    throw new BadRequestException("Poll end time must be between 5 minutes and 7 days from now")
  }
  return endsAt
}

/** Nested `poll: { create }` payload shared by posts, comments, stories and messages. */
export function buildPollCreate(creatorId: string, dto: CreatePollDto, endsAt: Date | null) {
  return {
    creatorId,
    question: dto.question,
    endsAt,
    options: {
      create: dto.options.map((text, position) => ({ text, position })),
    },
  }
}

/** Lightweight reference returned with posts/comments/stories/messages; full state comes from /polls/:id. */
export const pollRefSelect = { select: { id: true, question: true } } as const
