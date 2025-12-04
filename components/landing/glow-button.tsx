"use client";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { forwardRef } from "react";

type GlowButtonProps = React.ComponentProps<typeof Button>;

export const GlowButton = forwardRef<HTMLButtonElement, GlowButtonProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <Button
        ref={ref}
        className={cn(
          "group relative overflow-hidden transition-all duration-300",
          "hover:scale-[1.02] active:scale-[0.98]",
          "shadow-lg shadow-primary/20 hover:shadow-xl hover:shadow-primary/30",
          className
        )}
        {...props}
      >
        <span className="relative z-10">{children}</span>
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-primary via-primary/90 to-primary opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
      </Button>
    );
  }
);

GlowButton.displayName = "GlowButton";
