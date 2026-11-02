"use client"

import { Plus, X } from "lucide-react"

import { useLocale } from "@/lib/i18n/locale-context"
import {
  POLL_MAX_OPTIONS,
  POLL_MIN_OPTIONS,
  type PollDraft,
  type PollDuration,
} from "@/lib/polls"
import { cn } from "@/lib/utils"

type Props = {
  value: PollDraft
  onChange: (next: PollDraft) => void
  disabled?: boolean
  /** Story polls always close with the story, so no duration picker. */
  hideDuration?: boolean
  className?: string
}

const DURATIONS: { value: PollDuration; key: string }[] = [
  { value: "1h", key: "poll.h1" },
  { value: "1d", key: "poll.d1" },
  { value: "3d", key: "poll.d3" },
  { value: "7d", key: "poll.d7" },
  { value: "none", key: "poll.noLimit" },
]

const inputClass =
  "w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50"

export function PollComposer({ value, onChange, disabled, hideDuration, className }: Props) {
  const { t } = useLocale()

  const setOption = (index: number, text: string) =>
    onChange({ ...value, options: value.options.map((o, i) => (i === index ? text : o)) })

  const removeOption = (index: number) =>
    onChange({ ...value, options: value.options.filter((_, i) => i !== index) })

  return (
    <div className={cn("space-y-2 rounded-xl border bg-muted/30 p-3", className)}>
      <input
        value={value.question}
        onChange={(e) => onChange({ ...value, question: e.target.value })}
        placeholder={t("poll.question")}
        maxLength={200}
        disabled={disabled}
        className={cn(inputClass, "font-medium")}
      />

      {value.options.map((option, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            value={option}
            onChange={(e) => setOption(i, e.target.value)}
            placeholder={`${t("poll.option")} ${i + 1}`}
            maxLength={80}
            disabled={disabled}
            className={inputClass}
          />
          {value.options.length > POLL_MIN_OPTIONS ? (
            <button
              type="button"
              onClick={() => removeOption(i)}
              disabled={disabled}
              className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={`${t("poll.remove")} ${i + 1}`}
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {value.options.length < POLL_MAX_OPTIONS ? (
          <button
            type="button"
            onClick={() => onChange({ ...value, options: [...value.options, ""] })}
            disabled={disabled}
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {t("poll.addOption")}
          </button>
        ) : (
          <span />
        )}

        {hideDuration ? (
          <span className="text-xs text-muted-foreground">{t("poll.storyHint")}</span>
        ) : (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            {t("poll.duration")}
            <select
              value={value.duration}
              onChange={(e) => onChange({ ...value, duration: e.target.value as PollDuration })}
              disabled={disabled}
              className="rounded-md border bg-background px-2 py-1 text-xs text-foreground"
            >
              {DURATIONS.map((d) => (
                <option key={d.value} value={d.value}>
                  {t(d.key)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </div>
  )
}
