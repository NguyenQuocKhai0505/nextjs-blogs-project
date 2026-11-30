"use client"

import Link from "next/link"
import { PenSquare } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useLocale } from "@/lib/i18n/locale-context"

/** Translated bio + stats row for the profile header (the page itself is a server component). */
export function ProfileMeta({
  bio,
  isOwnProfile,
  postCount,
  followerCount,
  followingCount,
}: {
  bio: string | null
  isOwnProfile: boolean
  postCount: number
  followerCount: number
  followingCount: number
}) {
  const { t } = useLocale()

  const stats = [
    { value: postCount, label: postCount === 1 ? t("profile.post") : t("profile.posts") },
    { value: followerCount, label: t("profile.followers") },
    { value: followingCount, label: t("profile.following") },
  ]

  return (
    <>
      {bio ? (
        <p className="mt-4 max-w-2xl whitespace-pre-wrap text-sm leading-relaxed">{bio}</p>
      ) : isOwnProfile ? (
        <p className="mt-4 text-sm text-muted-foreground">{t("profile.noBioOwn")}</p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <dl className="flex gap-6 text-sm">
          {stats.map((s) => (
            <div key={s.label} className="flex items-baseline gap-1">
              <dt className="sr-only">{s.label}</dt>
              <dd className="font-display text-base font-bold tabular-nums">{s.value}</dd>
              <span aria-hidden className="text-muted-foreground">
                {s.label}
              </span>
            </div>
          ))}
        </dl>

        {isOwnProfile ? (
          <Button asChild size="sm" className="rounded-full">
            <Link href="/post/create">
              <PenSquare className="mr-1.5 h-4 w-4" />
              {t("profile.createPost")}
            </Link>
          </Button>
        ) : null}
      </div>
    </>
  )
}

export function useProfileEmptyLabel(isOwnProfile: boolean, ownerName: string) {
  const { t } = useLocale()
  return isOwnProfile
    ? t("profile.emptyOwn")
    : t("profile.emptyOther").replace("{name}", ownerName)
}
