import { redirect, notFound } from "next/navigation"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { ProfileNameWithBadge } from "@/components/user/profile-name-with-badge"
import { apiUrl } from "@/lib/api"
import ProfileFollowActions from "@/components/profile/profile-follow-actions"
import { EditProfileDialog } from "@/components/profile/edit-profile-dialog"
import { ProfilePostsSection } from "@/components/profile/profile-posts-section"
import { ProfileMeta } from "@/components/profile/profile-meta"
import { getAccessTokenFromCookies } from "@/lib/server-token"
import type { FeedPost } from "@/lib/types"

type MePayload = {
  id: string
  name: string
  email: string
  avatarUrl: string | null
  bio?: string | null
  role?: string
}

type PublicUser = {
  id: string
  name: string
  avatarUrl: string | null
  bio?: string | null
  role?: string
  followerCount?: number
  followingCount?: number
}

interface ProfilePageProps {
  params: Promise<{ userId: string }>
}

function getInitials(name?: string) {
  if (!name) return "U"
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2)
}

export default async function UserProfilePage({ params }: ProfilePageProps) {
  const { userId } = await params
  const token = await getAccessTokenFromCookies()
  if (!token) redirect("/auth")

  const [me, userData, posts] = await Promise.all([
    fetch(apiUrl("/me"), {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
    }).then((r) => (r.ok ? (r.json() as Promise<MePayload>) : null)),
    fetch(apiUrl(`/users/${encodeURIComponent(userId)}`), { cache: "no-store" }).then((r) =>
      r.ok ? (r.json() as Promise<PublicUser>) : null
    ),
    fetch(apiUrl(`/posts/by-author/${encodeURIComponent(userId)}`), { cache: "no-store" }).then(
      (r) => (r.ok ? (r.json() as Promise<FeedPost[]>) : [])
    ),
  ])

  if (!userData) notFound()

  const viewerId = me?.id
  const isOwnProfile = viewerId === userId
  const bio = (isOwnProfile ? me?.bio : null) ?? userData.bio ?? null

  return (
    <div className="space-y-5 pb-4">
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {/* Cover: brand gradient with a soft light spot and fade into the card */}
        <div className="ks-brand-gradient relative h-28 sm:h-36">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(255,255,255,0.35),transparent_60%)]" />
          <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-card/60 to-transparent" />
        </div>
        <div className="relative px-4 pb-5 sm:px-6">
          <div className="-mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-end gap-4">
              <div className="relative shrink-0">
                <Avatar className="h-24 w-24 border-4 border-card shadow-lg sm:h-28 sm:w-28">
                  {userData.avatarUrl ? (
                    <AvatarImage src={userData.avatarUrl} alt={userData.name} />
                  ) : null}
                  <AvatarFallback className="text-2xl">{getInitials(userData.name)}</AvatarFallback>
                </Avatar>
                {isOwnProfile && me ? (
                  <EditProfileDialog
                    currentName={me.name ?? userData.name}
                    currentEmail={me.email ?? ""}
                    currentAvatar={me.avatarUrl ?? userData.avatarUrl}
                    currentBio={me.bio ?? userData.bio ?? null}
                  />
                ) : null}
              </div>
              <div className="min-w-0 pb-1">
                <ProfileNameWithBadge name={userData.name} role={userData.role} />
                {isOwnProfile && me?.email ? (
                  <p className="text-sm text-muted-foreground">{me.email}</p>
                ) : null}
              </div>
            </div>
            {!isOwnProfile ? (
              <ProfileFollowActions targetUserId={userId} isOwnProfile={false} />
            ) : null}
          </div>

          <ProfileMeta
            bio={bio}
            isOwnProfile={isOwnProfile}
            postCount={posts.length}
            followerCount={userData.followerCount ?? 0}
            followingCount={userData.followingCount ?? 0}
          />
        </div>
      </div>

      <ProfilePostsSection
        posts={posts}
        viewerId={viewerId ?? null}
        viewerRole={me?.role === "ADMIN" ? "ADMIN" : "USER"}
        isOwnProfile={isOwnProfile}
        ownerName={userData.name}
      />
    </div>
  )
}
