import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { TRIAL_PERIOD_DAYS } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";
import { ContactDialog } from "./contact-dialog";
import { CipherField } from "./hero/cipher-field";

export function CTASection() {
  return (
    <section className="px-3 pt-24 pb-3 md:px-6 md:pt-40 md:pb-6">
      <div className="relative isolate mx-auto max-w-[1280px] overflow-hidden rounded-2xl bg-vault px-6 py-16 text-vault-ink md:rounded-3xl md:px-[72px] md:py-28">
        <CipherField className="absolute inset-0 -z-10 size-full font-mono max-md:opacity-40" />
        <h2 className="max-w-[12ch] font-display text-[clamp(2.625rem,6vw,5.25rem)] leading-[0.98] font-medium tracking-[-0.035em] text-balance">
          Get your keys out of Slack
        </h2>
        <div className="mt-9 flex flex-wrap gap-2.5">
          <Button
            asChild
            size="xl"
            className="bg-vault-ink text-white hover:bg-vault-ink/85"
          >
            <Link href="/sign-up">Start free</Link>
          </Button>
          <ContactDialog
            className={cn(
              buttonVariants({ size: "xl" }),
              "bg-white text-vault-ink hover:bg-white/85"
            )}
          >
            Talk to us
          </ContactDialog>
        </div>
        <p className="mt-6 max-w-[22ch] text-base text-pretty md:max-w-[40ch]">
          The Free plan needs no card. Pro starts with a{" "}
          <span className="whitespace-nowrap">{TRIAL_PERIOD_DAYS}-day</span>{" "}
          trial.
        </p>
      </div>
    </section>
  );
}
