"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { ChangePasswordDialog } from "@/components/profile/change-password-dialog"
import { DevicesDialog } from "@/components/profile/devices-dialog"
import { TwoFactorDialog } from "@/components/profile/two-factor-dialog"
import { authFetch } from "@/lib/auth-fetch"
import { clearAccessToken } from "@/lib/token"

// Moderation lives in apps/admin. Hidden in production unless the URL is configured.
const ADMIN_URL =
  process.env.NEXT_PUBLIC_ADMIN_URL?.trim().replace(/\/+$/, "") ||
  (process.env.NODE_ENV !== "production" ? "http://localhost:3001" : "")

function openAdmin(path: string) {
  window.open(`${ADMIN_URL}${path}`, "_blank", "noopener,noreferrer")
}
import {
  Flag,
  KeyRound,
  LogOut,
  MonitorSmartphone,
  Settings,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react"

type JwtUserMenuProps = {
  avatarUrl?: string | null
  displayName?: string | null
  role?: "USER" | "ADMIN" | null
}

export default function JwtUserMenu({
  avatarUrl,
  displayName,
  role = null,
}: JwtUserMenuProps) {
  const router = useRouter()
  const [changePasswordOpen, setChangePasswordOpen] = useState(false)
  const [devicesOpen, setDevicesOpen] = useState(false)
  const [twoFactorOpen, setTwoFactorOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  const handleLogout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await authFetch("/auth/logout", { method: "POST" })
    } catch {
      // Still clear the local token so the user is signed out on this device.
    } finally {
      clearAccessToken()
      router.refresh()
      router.push("/auth")
    }
  }

  const initials =
    displayName?.trim()?.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() ??
    "U"

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant={"ghost"} className="relative h-9 w-9 rounded-full">
            <Avatar className="h-9 w-9">
              {avatarUrl ? (
                <AvatarImage src={avatarUrl} alt={displayName ?? "User avatar"} />
              ) : null}
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem
            className="cursor-pointer"
            onClick={() => router.push("/profile")}
          >
            <UserIcon className="h-4 w-4" />
            <span>Profile</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            className="cursor-pointer"
            onSelect={(e) => {
              e.preventDefault()
              setChangePasswordOpen(true)
            }}
          >
            <KeyRound className="h-4 w-4" />
            <span>Change password</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            className="cursor-pointer"
            onSelect={(e) => {
              e.preventDefault()
              setDevicesOpen(true)
            }}
          >
            <MonitorSmartphone className="h-4 w-4" />
            <span>Devices</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            className="cursor-pointer"
            onSelect={(e) => {
              e.preventDefault()
              setTwoFactorOpen(true)
            }}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Two-factor auth</span>
          </DropdownMenuItem>

          {role === "ADMIN" && ADMIN_URL ? (
            <>
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={() => openAdmin("/categories")}
              >
                <Settings className="h-4 w-4" />
                <span>Manage categories</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={() => openAdmin("/reports")}
              >
                <Flag className="h-4 w-4" />
                <span>Content reports</span>
              </DropdownMenuItem>
            </>
          ) : null}

          <DropdownMenuSeparator />

          <DropdownMenuItem
            variant="destructive"
            className="cursor-pointer"
            disabled={loggingOut}
            onClick={() => void handleLogout()}
          >
            <LogOut className="h-4 w-4" />
            <span>Log out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ChangePasswordDialog
        open={changePasswordOpen}
        onOpenChange={setChangePasswordOpen}
      />
      <DevicesDialog open={devicesOpen} onOpenChange={setDevicesOpen} />
      <TwoFactorDialog open={twoFactorOpen} onOpenChange={setTwoFactorOpen} />
    </>
  )
}

