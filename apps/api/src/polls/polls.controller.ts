import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, UseGuards } from "@nestjs/common"
import { Throttle } from "@nestjs/throttler"
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard.js"
import { CurrentUserId } from "../common/decorators/current-user-id.decorator.js"
import { PollsService } from "./polls.service.js"
import { VotePollDto } from "./dto/vote-poll.dto.js"

@Controller("polls")
export class PollsController {
  constructor(private readonly polls: PollsService) {}

  @Get(":id")
  get(@CurrentUserId() viewerId: string | undefined, @Param("id", ParseIntPipe) id: number) {
    return this.polls.getPoll(id, viewerId)
  }

  @Post(":id/vote")
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  vote(
    @CurrentUserId() userId: string,
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: VotePollDto
  ) {
    return this.polls.vote(id, userId, dto.optionId)
  }

  @Delete(":id/vote")
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  unvote(@CurrentUserId() userId: string, @Param("id", ParseIntPipe) id: number) {
    return this.polls.unvote(id, userId)
  }
}
