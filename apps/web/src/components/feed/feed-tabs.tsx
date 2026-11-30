"use client"

import { cn } from "@/lib/utils"
import { useLocale } from "@/lib/i18n/locale-context"
import type { FeedMode } from "@/lib/types/feed"

type Props = {
  mode: FeedMode
  onModeChange: (mode: FeedMode) => void
  disabled?: boolean
}

export function FeedTabs({ mode, onModeChange, disabled }: Props) {
  const { t } = useLocale()

  const tabs: { id: FeedMode; label: string }[] = [
    { id: "forYou", label: t("home.feedForYou") },
    { id: "following", label: t("home.feedFollowing") },
  ]

  return (
    <div
      role="tablist"
      aria-label={t("home.feedTabsAria")}
      className="relative flex w-full gap-0 border-b border-border"
    >
      {/* One shared indicator that slides between tabs */}
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-0 flex h-0.5 justify-center transition-transform duration-300 ease-out motion-reduce:transition-none"
        style={{
          width: `${100 / tabs.length}%`,
          transform: `translateX(${Math.max(0, tabs.findIndex((x) => x.id === mode)) * 100}%)`,
        }}
      >
        <span className="h-full w-[calc(100%-3rem)] rounded-full bg-primary" />
      </span>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={mode === tab.id}
          disabled={disabled}
          className={cn(
            "relative flex-1 px-3 py-3 text-sm font-semibold transition-colors",
            mode === tab.id ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            disabled && "opacity-60"
          )}
          onClick={() => onModeChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
