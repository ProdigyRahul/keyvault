import type React from "react"

interface GlassInputWrapperProps {
  children: React.ReactNode
  className?: string
}

export function GlassInputWrapper({ children, className = "" }: GlassInputWrapperProps) {
  return (
    <div className={`rounded-2xl border border-border bg-foreground/5 backdrop-blur-sm transition-colors focus-within:border-primary/70 focus-within:bg-primary/5 ${className}`}>
      {children}
    </div>
  )
}
