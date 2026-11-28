// Minimal middleware: keeps signed-in users away from `/auth`.
// It only checks that the access-token cookie exists. If that token has
// expired, authFetch clears the cookie on the first 401 and sends the user
// back to /auth, so this cannot cause a redirect loop.

import { NextRequest, NextResponse } from "next/server"
import { ACCESS_TOKEN_COOKIE } from "@/lib/token"

export function middleware(request: NextRequest) {
  const hasToken = !!request.cookies.get(ACCESS_TOKEN_COOKIE)?.value

  if (request.nextUrl.pathname === "/auth" && hasToken) {
    return NextResponse.redirect(new URL("/", request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/auth"],
}
