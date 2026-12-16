import Image from "next/image";
import { SocialLinks } from "./social-links";

export function FounderSection() {
  return (
    <section className="px-3 pt-20 md:px-6 md:pt-32">
      <figure className="mx-auto max-w-[1280px] border-t border-border px-1 pt-10 md:px-0 md:pt-16">
        <blockquote className="max-w-[30ch] font-display text-[clamp(1.625rem,3vw,2.5rem)] leading-[1.15] font-medium tracking-[-0.025em] text-pretty md:max-w-[42ch]">
          I built KeyVault because I was tired of sharing API keys through Slack,
          storing them in plain text .env files, or using services that could
          technically read my secrets.{" "}
          <span className="whitespace-nowrap">Zero-knowledge</span> shouldn’t be
          a premium feature. It should be the default.
        </blockquote>
        <figcaption className="mt-8 flex flex-wrap items-center gap-4 md:mt-10">
          <Image
            src="/rahul.png"
            alt=""
            width={56}
            height={56}
            className="size-14 rounded-full object-cover"
          />
          <span className="text-base">
            <span className="block font-medium">Rahul Mistry</span>
            <span className="block text-muted-foreground">
              Founder and developer
            </span>
          </span>
          <SocialLinks className="max-sm:-ml-[13px] max-sm:w-full sm:ml-2" />
        </figcaption>
      </figure>
    </section>
  );
}
