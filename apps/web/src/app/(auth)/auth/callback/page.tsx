"use client"

import { useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"

import { setAccessToken } from "@/lib/token"

function readTokenFromUrl(searchParams: URLSearchParams): string | null {
  // The API puts the token in the URL fragment (#token=…). The query form is
  // still accepted so an older API deployment keeps working during rollout.
  const fromHash = new URLSearchParams(window.location.hash.slice(1)).get("token")
  return fromHash || searchParams.get("token")
}

export default function AuthCallbackPage() {
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const token = readTokenFromUrl(searchParams)
    // Remove the token from the address bar and browser history.
    window.history.replaceState(null, "", window.location.pathname)

    if (token) {
      setAccessToken(token)
      // If opened from a popup, notify opener (same origin only) then close.
      if (window.opener) {
        try {
          window.opener.postMessage({ type: "OAUTH_TOKEN", token }, window.location.origin)
        } finally {
          window.close()
        }
        return
      }

      router.replace("/")
      router.refresh()
      return
    }
    router.replace("/auth")
  }, [router, searchParams])

  return (
    <div className="text-sm text-muted-foreground">
      Completing sign-in...
    </div>
  )
}
