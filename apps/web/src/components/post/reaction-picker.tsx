"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ThumbsUp } from "lucide-react"
import { toast } from "sonner"

import { authFetch } from "@/lib/auth-fetch"
import { getAccessToken } from "@/lib/token"
import {
  REACTION_EMOJI,
  REACTION_LABEL,
  REACTION_TYPES,
  type ReactionStatus,
  type ReactionSummary,
  type ReactionType,
} from "@/lib/types/reactions"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ReactionListDialog } from "@/components/post/reaction-list-dialog"

type Props = {
  postId?: number
  reelId?: number
  initialCount?: number
  size?: "sm" | "md"
  className?: string
  onAuthRequired?: () => void
  /**
   * Increment to request a LIKE from outside (e.g. double-tap on the post image).
   * Never removes an existing reaction.
   */
  likeSignal?: number
}

const LONG_PRESS_MS = 400

function reactionPath(postId?: number, reelId?: number) {
  if (reelId != null) return `/reels/${reelId}/reaction`
  if (postId != null) return `/posts/id/${postId}/reaction`
  return "/posts/id/0/reaction"
}

function parseStatus(data: unknown, fallbackCount: number): ReactionStatus {
  const row = data as Record<string, unknown>
  const summary =
    row.summary && typeof row.summary === "object"
      ? (row.summary as ReactionSummary)
      : {}
  const reactionCount =
    typeof row.reactionCount === "number"
      ? row.reactionCount
      : typeof row.likeCount === "number"
        ? row.likeCount
        : fallbackCount
  const reaction =
    typeof row.reaction === "string" &&
    REACTION_TYPES.includes(row.reaction as ReactionType)
      ? (row.reaction as ReactionType)
      : row.liked === true
        ? "LIKE"
        : null
  return { reaction, reactionCount, summary }
}

function SummaryLine({
  summary,
  onOpen,
}: {
  summary: ReactionSummary
  onOpen: (reaction: ReactionType) => void
}) {
  const items = REACTION_TYPES.filter((t) => (summary[t] ?? 0) > 0)
  if (!items.length) return null
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
      {items.map((t) => (
        <button
          key={t}
          type="button"
          className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 transition-colors hover:bg-muted hover:text-foreground"
          title={REACTION_LABEL[t]}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onOpen(t)
          }}
        >
          {REACTION_EMOJI[t]} {summary[t]}
        </button>
      ))}
    </span>
  )
}

export function ReactionPicker({
  postId,
  reelId,
  initialCount = 0,
  size = "sm",
  className,
  onAuthRequired,
  likeSignal = 0,
}: Props) {
  const targetId = reelId ?? postId ?? 0
  const path = reactionPath(postId, reelId)
  const [myReaction, setMyReaction] = useState<ReactionType | null>(null)
  const [reactionCount, setReactionCount] = useState(initialCount)
  const [summary, setSummary] = useState<ReactionSummary>({})
  const [busy, setBusy] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [popKey, setPopKey] = useState(0)
  const [listOpen, setListOpen] = useState(false)
  const [listFilter, setListFilter] = useState<ReactionType | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressedRef = useRef(false)

  const clearPressTimer = useCallback(() => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current)
      pressTimerRef.current = null
    }
  }, [])

  const openPicker = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    setPickerOpen(true)
  }, [])

  const scheduleClosePicker = useCallback(() => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    // Brief delay so the cursor can cross the Like → emoji bridge without closing.
    closeTimerRef.current = setTimeout(() => setPickerOpen(false), 180)
  }, [])

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
      if (pressTimerRef.current) clearTimeout(pressTimerRef.current)
    }
  }, [])

  const openReactionList = useCallback((filter: ReactionType | null = null) => {
    if (reactionCount <= 0) return
    setListFilter(filter)
    setListOpen(true)
  }, [reactionCount])

  useEffect(() => {
    setReactionCount(initialCount)
  }, [targetId, initialCount])

  useEffect(() => {
    const token = getAccessToken()
    if (!token) {
      setMyReaction(null)
      return
    }
    let cancelled = false
    ;(async () => {
      const res = await authFetch(path, { cache: "no-store" })
      if (!res.ok || cancelled) return
      const data = parseStatus(await res.json(), initialCount)
      if (cancelled) return
      setMyReaction(data.reaction)
      setReactionCount(data.reactionCount)
      setSummary(data.summary)
    })()
    return () => {
      cancelled = true
    }
  }, [path, initialCount])

  useEffect(() => {
    if (!pickerOpen) return
    // pointerdown covers mouse and touch, so tapping outside closes it on mobile too.
    function onDocPointerDown(e: PointerEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setPickerOpen(false)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setPickerOpen(false)
    }
    document.addEventListener("pointerdown", onDocPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("pointerdown", onDocPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [pickerOpen])

  const pick = useCallback(
    async (type: ReactionType) => {
      if (!getAccessToken()) {
        onAuthRequired?.()
        return
      }
      setBusy(true)
      setPickerOpen(false)
      try {
        const res = await authFetch(path, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ reaction: type }),
        })
        if (!res.ok) throw new Error("fail")
        const data = parseStatus(await res.json(), reactionCount)
        setMyReaction(data.reaction)
        setReactionCount(data.reactionCount)
        setSummary(data.summary)
        setPopKey((k) => k + 1)
      } catch {
        toast.error("Could not update reaction.")
      } finally {
        setBusy(false)
      }
    },
    [path, reactionCount, onAuthRequired]
  )

  // External "like" request (double-tap). Refs keep this effect keyed on the signal only.
  const pickRef = useRef(pick)
  const myReactionRef = useRef(myReaction)
  useEffect(() => {
    pickRef.current = pick
    myReactionRef.current = myReaction
  })
  useEffect(() => {
    if (likeSignal <= 0) return
    if (myReactionRef.current) return
    void pickRef.current("LIKE")
  }, [likeSignal])

  const iconSize = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"
  const activeEmoji = myReaction ? REACTION_EMOJI[myReaction] : null

  return (
    <div
      ref={wrapRef}
      className={cn("relative inline-flex items-center gap-2", className)}
      // Hover only for a real mouse; touch uses long-press on the button below.
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") openPicker()
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") scheduleClosePicker()
      }}
    >
      {pickerOpen && (
        // Outer shell: padding-bottom is a hover bridge (margin was a dead gap and closed the picker).
        <div className="absolute bottom-full left-0 z-20 pb-2 pt-1">
          <div
            className="flex gap-1 rounded-full border bg-card px-2 py-1.5 shadow-lg"
            role="toolbar"
            aria-label="Choose reaction"
          >
            {REACTION_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                title={REACTION_LABEL[type]}
                disabled={busy}
                className={cn(
                  "grid h-9 w-9 place-items-center rounded-full text-xl transition-transform hover:scale-110 hover:bg-muted",
                  myReaction === type && "bg-primary/15 ring-2 ring-primary/40"
                )}
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  void pick(type)
                }}
              >
                {REACTION_EMOJI[type]}
              </button>
            ))}
          </div>
        </div>
      )}

      <Button
        type="button"
        variant={myReaction ? "default" : "outline"}
        size="sm"
        className={cn(
          "gap-1.5 rounded-full select-none [-webkit-touch-callout:none] transition-transform active:scale-90",
          size === "sm" ? "h-8 px-3" : "px-4"
        )}
        disabled={busy}
        aria-haspopup="true"
        aria-expanded={pickerOpen}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse") return
          longPressedRef.current = false
          clearPressTimer()
          pressTimerRef.current = setTimeout(() => {
            longPressedRef.current = true
            if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(10)
            openPicker()
          }, LONG_PRESS_MS)
        }}
        onPointerUp={clearPressTimer}
        onPointerCancel={clearPressTimer}
        onPointerLeave={(e) => {
          if (e.pointerType !== "mouse") clearPressTimer()
        }}
        // Stop the OS context menu / text selection that a long-press would trigger.
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (longPressedRef.current) {
            // The long-press already opened the picker; don't also toggle LIKE.
            longPressedRef.current = false
            return
          }
          void pick(myReaction ?? "LIKE")
        }}
        onKeyDown={(e) => {
          // Keyboard users: ArrowUp opens the picker (focus no longer auto-opens it).
          if (e.key === "ArrowUp") {
            e.preventDefault()
            openPicker()
          }
        }}
      >
        {activeEmoji ? (
          <span
            key={popKey}
            className="ks-reaction-pop text-base leading-none"
            aria-hidden
          >
            {activeEmoji}
          </span>
        ) : (
          <ThumbsUp className={iconSize} />
        )}
      </Button>
      {reactionCount > 0 ? (
        <button
          type="button"
          className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            openReactionList(null)
          }}
        >
          <span key={reactionCount} className="ks-count-tick">
            {reactionCount}
          </span>
        </button>
      ) : (
        <span className="text-xs font-medium text-muted-foreground">{reactionCount}</span>
      )}

      <SummaryLine summary={summary} onOpen={openReactionList} />

      <ReactionListDialog
        open={listOpen}
        onOpenChange={setListOpen}
        postId={postId}
        reelId={reelId}
        filterReaction={listFilter}
      />
    </div>
  )
}
