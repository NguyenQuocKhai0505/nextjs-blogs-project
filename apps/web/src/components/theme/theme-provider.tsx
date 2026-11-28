"use client"
import { ThemeProvider as NextThemesProvider, ThemeProviderProps } from "next-themes"
import { NotificationProvider } from "@/contexts/notification-context"

interface ExtendedThemeProviderProps extends ThemeProviderProps {
  containerClassName?: string
}

export function ThemeProvider({ children, containerClassName, ...props }: ExtendedThemeProviderProps) {
  return (
    <NextThemesProvider {...props}>
      <NotificationProvider>
        <div className={containerClassName}>{children}</div>
      </NotificationProvider>
    </NextThemesProvider>
  )
}
