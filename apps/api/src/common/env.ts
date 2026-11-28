const REQUIRED_ENV = ["DATABASE_URL", "JWT_ACCESS_SECRET", "JWT_SOCKET_SECRET"] as const

type RequiredEnv = (typeof REQUIRED_ENV)[number]

/** Fail fast at startup instead of silently running with a guessable secret. */
export function assertRequiredEnv() {
  const missing = REQUIRED_ENV.filter((key) => !process.env[key]?.trim())
  if (missing.length > 0) {
    throw new Error(`[api] Missing required env: ${missing.join(", ")}`)
  }
}

export function requireEnv(key: RequiredEnv): string {
  const value = process.env[key]?.trim()
  if (!value) throw new Error(`[api] Missing required env: ${key}`)
  return value
}
