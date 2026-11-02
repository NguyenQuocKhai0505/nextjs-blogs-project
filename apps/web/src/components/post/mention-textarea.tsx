"use client"

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react"
import Image from "next/image"

import { apiUrl } from "@/lib/api"
import type { MentionUser } from "@/lib/mentions"
import { cn } from "@/lib/utils"

type SuggestedUser = { id: string; name: string; avatarUrl: string | null }

type MentionTextareaProps = Omit<
  React.TextareaHTMLAttributes<HTMLTextAreaElement>,
  "value" | "onChange"
> & {
  value: string
  onChange: (value: string) => void
  mentions: MentionUser[]
  onMentionsChange: (mentions: MentionUser[]) => void
}

const QUERY_RE = /(?:^|\s)@([^\s@]{1,30})$/
const SEARCH_DELAY_MS = 200

export const MentionTextarea = forwardRef<HTMLTextAreaElement, MentionTextareaProps>(
  function MentionTextarea(
    { value, onChange, mentions, onMentionsChange, className, onKeyDown, onBlur, ...rest },
    forwardedRef
  ) {
    const innerRef = useRef<HTMLTextAreaElement>(null)
    useImperativeHandle(forwardedRef, () => innerRef.current as HTMLTextAreaElement)

    const [query, setQuery] = useState<{ text: string; start: number; end: number } | null>(null)
    const [results, setResults] = useState<SuggestedUser[]>([])
    const [activeIndex, setActiveIndex] = useState(0)

    const updateQuery = (text: string, caret: number) => {
      const match = QUERY_RE.exec(text.slice(0, caret))
      if (!match) {
        setQuery(null)
        return
      }
      setQuery({ text: match[1], start: caret - match[1].length - 1, end: caret })
    }

    const queryText = query?.text ?? null

    useEffect(() => {
      if (!queryText) {
        setResults([])
        return
      }
      let cancelled = false
      const timer = setTimeout(async () => {
        try {
          const res = await fetch(
            apiUrl(`/search-users?q=${encodeURIComponent(queryText)}&limit=6`),
            { cache: "no-store" }
          )
          const data = res.ok ? ((await res.json()) as SuggestedUser[]) : []
          if (cancelled) return
          setResults(
            (Array.isArray(data) ? data : []).map((u) => ({
              id: u.id,
              name: u.name,
              avatarUrl: u.avatarUrl ?? null,
            }))
          )
          setActiveIndex(0)
        } catch {
          if (!cancelled) setResults([])
        }
      }, SEARCH_DELAY_MS)
      return () => {
        cancelled = true
        clearTimeout(timer)
      }
    }, [queryText])

    const open = query !== null && results.length > 0

    const selectUser = (user: SuggestedUser) => {
      if (!query) return
      const inserted = `@${user.name} `
      const next = value.slice(0, query.start) + inserted + value.slice(query.end)
      onChange(next)
      onMentionsChange([
        ...mentions.filter((m) => m.id !== user.id),
        { id: user.id, name: user.name },
      ])
      setQuery(null)
      setResults([])

      const caret = query.start + inserted.length
      requestAnimationFrame(() => {
        const el = innerRef.current
        if (!el) return
        el.focus()
        el.setSelectionRange(caret, caret)
      })
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (open) {
        if (e.key === "ArrowDown") {
          e.preventDefault()
          setActiveIndex((i) => (i + 1) % results.length)
          return
        }
        if (e.key === "ArrowUp") {
          e.preventDefault()
          setActiveIndex((i) => (i - 1 + results.length) % results.length)
          return
        }
        if (e.key === "Enter" || e.key === "Tab") {
          e.preventDefault()
          selectUser(results[activeIndex] ?? results[0])
          return
        }
        if (e.key === "Escape") {
          e.preventDefault()
          setQuery(null)
          return
        }
      }
      onKeyDown?.(e)
    }

    return (
      <div className="relative">
        <textarea
          {...rest}
          ref={innerRef}
          value={value}
          className={className}
          onChange={(e) => {
            onChange(e.target.value)
            updateQuery(e.target.value, e.target.selectionStart ?? e.target.value.length)
          }}
          onKeyDown={handleKeyDown}
          onKeyUp={(e) => {
            if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
              const el = e.currentTarget
              updateQuery(el.value, el.selectionStart ?? el.value.length)
            }
          }}
          onClick={(e) => {
            const el = e.currentTarget
            updateQuery(el.value, el.selectionStart ?? el.value.length)
          }}
          onBlur={(e) => {
            setQuery(null)
            onBlur?.(e)
          }}
          aria-autocomplete="list"
        />

        {open ? (
          <ul
            role="listbox"
            className="absolute left-0 top-full z-50 mt-1 max-h-60 w-full max-w-xs overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg"
          >
            {results.map((user, i) => (
              <li key={user.id} role="option" aria-selected={i === activeIndex}>
                <button
                  type="button"
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm",
                    i === activeIndex ? "bg-accent text-accent-foreground" : "hover:bg-accent/60"
                  )}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    selectUser(user)
                  }}
                  onMouseEnter={() => setActiveIndex(i)}
                >
                  <span className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-xs font-medium">
                    {user.avatarUrl ? (
                      <Image src={user.avatarUrl} alt="" fill className="object-cover" sizes="28px" />
                    ) : (
                      user.name.charAt(0).toUpperCase()
                    )}
                  </span>
                  <span className="truncate">{user.name}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    )
  }
)
