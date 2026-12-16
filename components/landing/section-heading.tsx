import { cn } from "@/lib/utils";

interface SectionHeadingProps {
  title: string;
  description?: React.ReactNode;
  className?: string;
}

/** Title on the left, supporting copy on the right, like the hero. */
export function SectionHeading({
  title,
  description,
  className,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "grid gap-4 px-1 md:px-0 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-end lg:gap-12",
        className
      )}
    >
      <h2 className="max-w-[18ch] font-display text-[clamp(2.125rem,4vw,3.5rem)] leading-[1.02] font-medium tracking-[-0.03em] text-balance">
        {title}
      </h2>
      {description && (
        <p className="max-w-[46ch] text-[17px] leading-relaxed text-pretty text-muted-foreground lg:pb-1">
          {description}
        </p>
      )}
    </div>
  );
}
