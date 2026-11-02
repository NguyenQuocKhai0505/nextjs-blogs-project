import { authFetch } from "@/lib/auth-fetch"

/** Light reference embedded in posts, comments, stories and messages. */
export type PollRef = { id: number; question: string }

export type PollState = {
  id: number
  question: string
  endsAt: string | null
  isClosed: boolean
  totalVotes: number
  options: { id: number; text: string; voteCount: number }[]
  myOptionId: number | null
  target: "post" | "comment" | "story" | "message"
}

/** Payload accepted by the API wherever a poll can be attached. */
export type PollInput = { question: string; options: string[]; endsAt?: string }

export type PollDuration = "none" | "1h" | "1d" | "3d" | "7d"

export type PollDraft = { question: string; options: string[]; duration: PollDuration }

export const POLL_MIN_OPTIONS = 2
export const POLL_MAX_OPTIONS = 4

const DURATION_MS: Record<Exclude<PollDuration, "none">, number> = {
  "1h": 60 * 60 * 1000,
  "1d": 24 * 60 * 60 * 1000,
  "3d": 3 * 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000 - 60 * 1000,
}

export function emptyPollDraft(duration: PollDuration = "1d"): PollDraft {
  return { question: "", options: ["", ""], duration }
}

/**
 * Validates a draft the same way the API does and builds the request payload.
 * Returns an i18n error key instead of throwing so forms can show it inline.
 */
export function toPollInput(
  draft: PollDraft
): { ok: true; poll: PollInput } | { ok: false; error: "poll.errQuestion" | "poll.errOptions" } {
  const question = draft.question.trim()
  if (!question) return { ok: false, error: "poll.errQuestion" }

  const options = draft.options.map((o) => o.trim()).filter(Boolean)
  const unique = new Set(options.map((o) => o.toLowerCase()))
  if (options.length < POLL_MIN_OPTIONS || unique.size !== options.length) {
    return { ok: false, error: "poll.errOptions" }
  }

  const poll: PollInput = { question, options }
  if (draft.duration !== "none") {
    poll.endsAt = new Date(Date.now() + DURATION_MS[draft.duration]).toISOString()
  }
  return { ok: true, poll }
}

async function readPoll(res: Response): Promise<PollState> {
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: unknown } | null
    throw Object.assign(new Error(typeof body?.message === "string" ? body.message : "Poll request failed"), {
      status: res.status,
    })
  }
  return (await res.json()) as PollState
}

export async function fetchPoll(pollId: number) {
  return readPoll(await authFetch(`/polls/${pollId}`, { cache: "no-store" }))
}

export async function votePoll(pollId: number, optionId: number) {
  return readPoll(
    await authFetch(`/polls/${pollId}/vote`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ optionId }),
    })
  )
}

export async function unvotePoll(pollId: number) {
  return readPoll(await authFetch(`/polls/${pollId}/vote`, { method: "DELETE" }))
}

/** "2d", "5h", "12m" until `endsAt`. */
export function formatTimeLeft(endsAt: string, now = Date.now()) {
  const ms = new Date(endsAt).getTime() - now
  if (ms <= 0) return null
  const minutes = Math.ceil(ms / 60_000)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h`
  return `${Math.round(hours / 24)}d`
}
