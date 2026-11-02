"use client"

import { useEffect, useState } from "react"
import { BarChart3, Check, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { useLocale } from "@/lib/i18n/locale-context"
import { fetchPoll, formatTimeLeft, unvotePoll, votePoll, type PollState } from "@/lib/polls"
import { getAccessToken } from "@/lib/token"
import { cn } from "@/lib/utils"

type Props = {
  pollId: number
  /** `story` = light text over media, `bubble` = inside a chat message. */
  variant?: "default" | "story" | "bubble"
  /** Counts pushed over the socket (chat); merged without touching this viewer's own choice. */
  liveState?: PollState | null
  className?: string
}

export function PollCard({ pollId, variant = "default", liveState, className }: Props) {
  const { t } = useLocale()
  const [poll, setPoll] = useState<PollState | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    setFailed(false)
    fetchPoll(pollId)
      .then((data) => {
        if (!cancelled) setPoll(data)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [pollId])

  useEffect(() => {
    if (!liveState || liveState.id !== pollId) return
    setPoll((prev) => (prev ? { ...liveState, myOptionId: prev.myOptionId } : prev))
  }, [liveState, pollId])

  const story = variant === "story"
  const shell = cn(
    "rounded-2xl p-3 text-sm",
    story
      ? "bg-black/45 text-white backdrop-blur-sm"
      : variant === "bubble"
        ? "min-w-[220px] bg-background text-foreground ring-1 ring-border"
        : "border bg-card",
    className
  )

  if (failed) {
    return <div className={cn(shell, "text-muted-foreground")}>{t("poll.loadFail")}</div>
  }
  if (!poll) {
    return (
      <div className={cn(shell, "flex items-center justify-center py-6")}>
        <Loader2 className="h-4 w-4 animate-spin opacity-70" />
      </div>
    )
  }

  const closed = poll.isClosed || (poll.endsAt != null && new Date(poll.endsAt).getTime() <= Date.now())
  const showResults = closed || poll.myOptionId != null
  const timeLeft = !closed && poll.endsAt ? formatTimeLeft(poll.endsAt) : null

  const run = async (action: () => Promise<PollState>) => {
    if (!getAccessToken()) {
      toast.error(t("poll.signIn"))
      return
    }
    setBusy(true)
    try {
      setPoll(await action())
    } catch (err) {
      const message = err instanceof Error ? err.message : ""
      toast.error(message || t("poll.voteFail"))
    } finally {
      setBusy(false)
    }
  }

  const choose = (optionId: number) => {
    if (closed || busy || optionId === poll.myOptionId) return
    void run(() => votePoll(poll.id, optionId))
  }

  return (
    <div
      className={shell}
      // Story viewers navigate on tap; keep poll interactions from skipping the story.
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="mb-2 flex items-start gap-2">
        <BarChart3 className={cn("mt-0.5 h-4 w-4 shrink-0", story ? "text-white/80" : "text-primary")} />
        <p className="font-semibold leading-snug">{poll.question}</p>
      </div>

      <ul className="space-y-1.5">
        {poll.options.map((option) => {
          const percent = poll.totalVotes > 0 ? Math.round((option.voteCount / poll.totalVotes) * 100) : 0
          const mine = option.id === poll.myOptionId
          return (
            <li key={option.id}>
              <button
                type="button"
                onClick={() => choose(option.id)}
                disabled={closed || busy}
                aria-pressed={mine}
                className={cn(
                  "relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-xl border px-3 py-2 text-left transition",
                  story ? "border-white/40" : "border-border",
                  !showResults && !closed && (story ? "hover:bg-white/15" : "hover:bg-accent"),
                  mine && (story ? "border-white" : "border-primary"),
                  closed ? "cursor-default" : "disabled:opacity-70"
                )}
              >
                {showResults ? (
                  <span
                    aria-hidden
                    className={cn(
                      "absolute inset-y-0 left-0 transition-[width] duration-500",
                      story ? "bg-white/25" : mine ? "bg-primary/20" : "bg-muted"
                    )}
                    style={{ width: `${percent}%` }}
                  />
                ) : null}
                <span className="relative flex min-w-0 items-center gap-1.5">
                  {mine ? <Check className="h-4 w-4 shrink-0" /> : null}
                  <span className="truncate">{option.text}</span>
                </span>
                {showResults ? (
                  <span className="relative shrink-0 text-xs font-semibold tabular-nums">{percent}%</span>
                ) : null}
              </button>
            </li>
          )
        })}
      </ul>

      <div className={cn("mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs", story ? "text-white/75" : "text-muted-foreground")}>
        <span>
          {poll.totalVotes} {poll.totalVotes === 1 ? t("poll.vote") : t("poll.votes")}
        </span>
        {closed ? <span>· {t("poll.ended")}</span> : timeLeft ? <span>· {timeLeft} {t("poll.left")}</span> : null}
        {poll.myOptionId != null && !closed ? (
          <button
            type="button"
            onClick={() => void run(() => unvotePoll(poll.id))}
            disabled={busy}
            className="ml-auto font-medium hover:underline disabled:opacity-50"
          >
            {t("poll.removeVote")}
          </button>
        ) : null}
        {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
      </div>
    </div>
  )
}
