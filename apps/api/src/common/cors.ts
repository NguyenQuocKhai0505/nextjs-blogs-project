import type { CorsOptions } from "@nestjs/common/interfaces/external/cors-options.interface"

function collectAllowedOrigins(): Set<string> {
  const allowed = new Set<string>()
  allowed.add("http://localhost:3000")
  allowed.add("http://localhost:3001") // apps/admin
  allowed.add("http://127.0.0.1:3000")
  allowed.add("http://127.0.0.1:3001")

  const webUrl = process.env.WEB_URL?.trim()
  if (webUrl) allowed.add(webUrl)

  const adminUrl = process.env.ADMIN_URL?.trim()
  if (adminUrl) allowed.add(adminUrl)

  const extra = process.env.CORS_ORIGINS?.split(",") ?? []
  for (const raw of extra) {
    const o = raw.trim()
    if (o) allowed.add(o)
  }

  return allowed
}

/**
 * Vercel preview URLs look like `<project>-<hash>-<scope>.vercel.app` or
 * `<project>-git-<branch>-<scope>.vercel.app`. Only previews of *our* project
 * are allowed — not every site hosted on vercel.app.
 *
 * The project prefix comes from VERCEL_PROJECT_PREFIX, or is derived from
 * WEB_URL when that is a `*.vercel.app` host (e.g. ksocial.vercel.app → "ksocial-").
 */
function vercelPreviewPrefix(): string | null {
  const explicit = process.env.VERCEL_PROJECT_PREFIX?.trim()
  if (explicit) return explicit.endsWith("-") ? explicit : `${explicit}-`

  const webUrl = process.env.WEB_URL?.trim()
  if (!webUrl) return null
  try {
    const host = new URL(webUrl).hostname
    if (!host.endsWith(".vercel.app")) return null
    return `${host.slice(0, -".vercel.app".length)}-`
  } catch {
    return null
  }
}

function isVercelPreviewOrigin(origin: string): boolean {
  const prefix = vercelPreviewPrefix()
  if (!prefix) return false
  try {
    const host = new URL(origin).hostname
    return host.endsWith(".vercel.app") && host.startsWith(prefix)
  } catch {
    return false
  }
}

/** Shared by REST CORS and the Socket.IO gateways. Reads env on every call. */
export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true
  return collectAllowedOrigins().has(origin) || isVercelPreviewOrigin(origin)
}

/** Socket.IO `cors.origin` callback; evaluated per handshake, after .env is loaded. */
export function socketCorsOrigin(
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void
) {
  callback(null, isAllowedOrigin(origin))
}

export function buildCorsOptions(): CorsOptions {
  return {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        callback(null, true)
        return
      }
      callback(new Error(`CORS blocked origin: ${origin}`), false)
    },
    credentials: true,
  }
}
