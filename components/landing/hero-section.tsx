import Link from "next/link";
import { SiGithub } from "@icons-pack/react-simple-icons";
import { Button } from "@/components/ui/button";
import { SplitVault } from "./hero/split-vault";
import { REPO_URL } from "./links";

const FACTS = [
  { term: "AES-256-GCM", detail: "A fresh IV for every value you save" },
  { term: "PBKDF2, 600,000 rounds", detail: "Between a guess and your keys" },
  { term: "RSA-3072", detail: "How a project key reaches a new teammate" },
  { term: "Bound to its place", detail: "Useless if copied to another project" },
];

export function HeroSection() {
  return (
    <section className="px-3 pt-24 md:px-6 md:pt-32">
      <div className="mx-auto max-w-[1280px]">
        <div className="grid gap-6 px-1 pb-8 md:px-0 md:pb-12 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-end lg:gap-12">
          <h1 className="font-display text-[clamp(2.625rem,5.4vw,4.75rem)] leading-[0.98] font-medium tracking-[-0.035em] text-balance">
            Share secrets with your team. Not with us.
          </h1>
          <div className="lg:pb-1.5">
            <p className="max-w-[46ch] text-[17px] leading-relaxed text-pretty text-muted-foreground">
              KeyVault encrypts every API key and .env value in your browser
              before it syncs. We store the ciphertext and can’t open it.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Button asChild variant="ink" size="xl">
                <Link href="/sign-up">Start free</Link>
              </Button>
              <Button asChild variant="outline" size="xl">
                <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
                  <SiGithub aria-hidden />
                  Read the source
                </a>
              </Button>
            </div>
          </div>
        </div>

        <SplitVault />

        <dl className="grid grid-cols-1 gap-x-8 px-1 pt-2 sm:grid-cols-2 md:px-0 md:pt-8 lg:grid-cols-4">
          {FACTS.map((fact) => (
            <div
              key={fact.term}
              className="border-b border-border py-4 last:border-0 sm:border-0 lg:py-0"
            >
              <dt className="text-[15px] font-medium">{fact.term}</dt>
              <dd className="mt-1 text-[15px] text-muted-foreground">
                {fact.detail}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
