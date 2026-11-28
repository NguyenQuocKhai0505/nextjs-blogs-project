import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common"
import { Throttle } from "@nestjs/throttler"
import { AuthService } from "./auth.service.js"
import { RegisterDto } from "./dto/register.dto.js"
import { LoginDto } from "./dto/login.dto.js"
import { LoginTwoFactorDto, TwoFactorCodeDto } from "./dto/login-two-factor.dto.js"
import {
  ChangePasswordDto,
  ConfirmChangePasswordDto,
} from "./dto/change-password.dto.js"
import { ForgotPasswordDto, ResetPasswordDto } from "./dto/forgot-password.dto.js"
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard.js"
import { CurrentUserId } from "../common/decorators/current-user-id.decorator.js"
import { CurrentSessionId } from "../common/decorators/current-session-id.decorator.js"
import { GoogleAuthGuard } from "./google-auth.guard.js"
import type { Request, Response } from "express"
import { getSessionMeta } from "./session-meta.js"

@Controller("auth")
export class AuthController {
  private readonly auth: AuthService

  // NOTE: Don't rely on TS parameter properties here.
  // Some TS runtime transpilers can fail to emit assignments for them,
  // causing `this.auth` to be undefined at runtime.
  constructor(auth: AuthService) {
    this.auth = auth
  }

  @Post("register")
  register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.auth.register(dto, getSessionMeta(req))
  }

  /** Limit brute-force attempts (keyed by IP when not authenticated). */
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post("login")
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto, getSessionMeta(req))
  }

  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post("login/2fa")
  loginTwoFactor(@Body() dto: LoginTwoFactorDto, @Req() req: Request) {
    return this.auth.verifyLoginTwoFactor(dto, getSessionMeta(req))
  }

  @Throttle({ default: { ttl: 60_000, limit: 3 } })
  @Post("forgot-password")
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto)
  }

  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post("reset-password")
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto)
  }

  @Throttle({ default: { ttl: 60_000, limit: 3 } })
  @Post("change-password/request")
  @UseGuards(JwtAuthGuard)
  requestChangePassword(
    @CurrentUserId() userId: string,
    @Body() dto: ChangePasswordDto
  ) {
    return this.auth.requestChangePassword(userId, dto)
  }

  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post("change-password/confirm")
  @UseGuards(JwtAuthGuard)
  confirmChangePassword(
    @CurrentUserId() userId: string,
    @CurrentSessionId() sessionId: string,
    @Body() dto: ConfirmChangePasswordDto
  ) {
    return this.auth.confirmChangePassword(userId, dto, sessionId)
  }

  @Throttle({ default: { ttl: 60_000, limit: 3 } })
  @Post("2fa/enable/request")
  @UseGuards(JwtAuthGuard)
  requestEnableTwoFactor(@CurrentUserId() userId: string) {
    return this.auth.requestTwoFactorToggle(userId, true)
  }

  @Throttle({default:{ttl: 60_000, limit: 5}})
  @Post("2fa/enable/confirm")
  @UseGuards(JwtAuthGuard)
  confirmEnableTwoFactor(@CurrentUserId() userId: string, @Body() dto: TwoFactorCodeDto){
    return this.auth.confirmTwoFactorToggle(userId,true,dto)
  }

  @Throttle({default:{ttl: 60_000, limit: 3}})
  @Post("2fa/disable/request")
  @UseGuards(JwtAuthGuard)
  requestDisableTwoFactor(@CurrentUserId() userId: string){
    return this.auth.requestTwoFactorToggle(userId, false)
  }

  @Throttle({default:{ttl: 60_000, limit: 5}})
  @Post("2fa/disable/confirm")
  @UseGuards(JwtAuthGuard)
  confirmDisableTwoFactor(@CurrentUserId() userId: string, @Body() dto: TwoFactorCodeDto){
    return this.auth.confirmTwoFactorToggle(userId,false,dto)
  }

  @Post("socket-token")
  @UseGuards(JwtAuthGuard)
  socketToken(@CurrentUserId() userId: string) {
    return this.auth.issueSocketToken(userId)
  }

  @Get("google")
  @UseGuards(GoogleAuthGuard)
  googleAuth() {
    return
  }

  @Get("google/callback")
  @UseGuards(GoogleAuthGuard)
  async googleCallback(@Req() req: Request, @Res() res: Response) {
    const oauthUser = req.user as unknown
    if (!oauthUser) {
      throw new UnauthorizedException(
        "Google OAuth failed: missing user payload. Check GOOGLE_* env and callback URL."
      )
    }
    const { accessToken } = await this.auth.loginWithOAuth(
      oauthUser as {
        provider: "google"
        providerAccountId: string
        email: string | null
        name: string
        avatarUrl: string | null
      },
      getSessionMeta(req)
    )
    const redirectUrl =
      process.env.WEB_AUTH_CALLBACK_URL ?? "http://localhost:3000/auth/callback"
    // Fragment, not query: the token never reaches server logs, proxies or Referer headers.
    return res.redirect(`${redirectUrl}#token=${encodeURIComponent(accessToken)}`)
  }

}
