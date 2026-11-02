import { Module } from "@nestjs/common"
import { JwtModule } from "@nestjs/jwt"
import { ChatModule } from "../chat/chat.module.js"
import { PollsController } from "./polls.controller.js"
import { PollsService } from "./polls.service.js"

@Module({
  imports: [JwtModule.register({}), ChatModule],
  controllers: [PollsController],
  providers: [PollsService],
})
export class PollsModule {}
