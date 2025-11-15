"use client"

import * as React from "react"
import * as ProgressPrimitive from "@radix-ui/react-progress"

import { cn } from "@/lib/utils"

function Progress({
  className,
  value,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root>) {
  // Clamp value to 0-100 range (null/undefined allowed for indeterminate state)
  const clampedValue = value !== undefined && value !== null
    ? Math.min(Math.max(value, 0), 100)
    : undefined;

  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={clampedValue}
      className={cn(
        "bg-primary/20 relative h-2 w-full overflow-hidden rounded-full",
        className
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className="bg-primary h-full w-full flex-1 transition-all"
        style={{ transform: `translateX(-${100 - (clampedValue || 0)}%)` }}
      />
    </ProgressPrimitive.Root>
  )
}

export { Progress }
