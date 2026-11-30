import { redirect } from "next/navigation"
import { getAccessTokenFromCookies } from "@/lib/server-token"
import { authFetchServer } from "@/lib/auth-fetch-server"

/**
 * `/profile` is "my profile": it renders the same page as `/profile/<my id>`,
 * so there is one profile layout to maintain.
 */
export default async function ProfilePage() {
  const token = await getAccessTokenFromCookies()
  if (!token) redirect("/auth")

  const res = await authFetchServer("/me")
  if (!res.ok) redirect("/auth")
  const me = (await res.json()) as { id: string }

  redirect(`/profile/${encodeURIComponent(me.id)}`)
}
