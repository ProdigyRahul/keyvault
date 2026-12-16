import { Check, Eye, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./section-heading";

function Tile({
  title,
  description,
  className,
  children,
}: {
  title: string;
  description: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <article
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border border-border bg-card",
        className
      )}
    >
      <div className="p-6 md:p-8">
        <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
        <p className="mt-2 max-w-[44ch] text-base leading-relaxed text-pretty text-muted-foreground">
          {description}
        </p>
      </div>
      <div className="mt-auto" aria-hidden>
        {children}
      </div>
    </article>
  );
}

type Access = "edit" | "view" | "none";

const ACCESS: Record<
  Access,
  { label: string; icon: typeof Check; className: string }
> = {
  edit: {
    label: "Can edit",
    icon: Check,
    className: "bg-vault text-vault-ink font-medium",
  },
  view: {
    label: "Can view",
    icon: Eye,
    className: "bg-muted text-foreground",
  },
  none: {
    label: "No access",
    icon: Minus,
    className: "text-muted-foreground",
  },
};

const TEAM: { name: string; role: string; access: [Access, Access, Access] }[] =
  [
    { name: "Maya", role: "Backend lead", access: ["edit", "edit", "edit"] },
    { name: "Theo", role: "Frontend", access: ["edit", "view", "none"] },
    { name: "Iris", role: "Contractor", access: ["edit", "none", "none"] },
  ];

function AccessMatrix() {
  return (
    <div className="border-t border-border text-sm">
      <div className="grid grid-cols-[minmax(0,1.1fr)_repeat(3,minmax(0,1fr))] items-center gap-2 px-4 py-3 text-[13px] text-muted-foreground md:px-8">
        <span />
        <span>
          <span className="sm:hidden">Dev</span>
          <span className="hidden sm:inline">Development</span>
        </span>
        <span>Staging</span>
        <span>
          <span className="sm:hidden">Prod</span>
          <span className="hidden sm:inline">Production</span>
        </span>
      </div>
      {TEAM.map((person) => (
        <div
          key={person.name}
          className="grid grid-cols-[minmax(0,1.1fr)_repeat(3,minmax(0,1fr))] items-center gap-2 border-t border-border px-4 py-3.5 md:px-8"
        >
          <span className="min-w-0">
            <span className="block font-medium">{person.name}</span>
            <span className="hidden text-[13px] text-muted-foreground sm:block">
              {person.role}
            </span>
          </span>
          {person.access.map((level, index) => {
            const { label, icon: Icon, className } = ACCESS[level];
            return (
              <span
                key={index}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 justify-self-start rounded-md text-[13px] whitespace-nowrap",
                  level !== "none" && "px-2.5",
                  className
                )}
              >
                <Icon className="size-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

const ENV_FILE = [
  ["# copied from Slack, March"],
  ["DATABASE_URL", "postgres://api:hunter2@db"],
  ["STRIPE_SECRET_KEY", "sk_live_not-a-real-key"],
  ["JWT_SIGNING_KEY", "rotate-me-every-quarter"],
  ["REDIS_URL", "redis://default:swordfish"],
  ["SMTP_PASSWORD", "please-stop-slacking-this"],
];

function EnvFile() {
  return (
    <div className="relative ml-6 rounded-tl-xl border-t border-l border-border bg-background md:ml-8">
      <div className="flex h-11 items-center justify-between border-b border-border pr-5 pl-4 text-[13px]">
        <span className="font-mono font-medium">.env</span>
        <span className="text-muted-foreground">5 secrets found</span>
      </div>
      <div className="overflow-hidden py-4 font-mono text-[13px] leading-7 whitespace-nowrap">
        {ENV_FILE.map(([key, value], index) => (
          <div key={key} className="flex">
            <span className="w-10 shrink-0 pr-3 text-right text-muted-foreground tabular-nums">
              {index + 1}
            </span>
            {value ? (
              <span>
                <span className="font-medium">{key}</span>
                <span className="text-muted-foreground">={value}</span>
              </span>
            ) : (
              <span className="text-muted-foreground">{key}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const EVENTS = [
  { who: "Maya", what: "added", target: "DATABASE_URL", when: "2 min ago" },
  { who: "Theo", what: "exported", target: "Staging", when: "1 hour ago" },
  { who: "Iris", what: "joined", target: "payments-api", when: "yesterday" },
  { who: "Maya", what: "updated", target: "REDIS_URL", when: "3 days ago" },
];

function AuditTrail() {
  return (
    <ol className="border-t border-border">
      {EVENTS.map((event) => (
        <li
          key={event.who + event.target}
          className="flex items-baseline gap-2 border-b border-border px-6 py-3.5 text-[15px] last:border-0 md:px-8"
        >
          <span className="font-medium">{event.who}</span>
          <span className="text-muted-foreground">{event.what}</span>
          <span className="min-w-0 truncate font-mono text-[13px]">
            {event.target}
          </span>
          <span className="ml-auto shrink-0 text-[13px] text-muted-foreground">
            {event.when}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Terminal() {
  return (
    <div className="mx-6 rounded-t-xl bg-[#08180f] px-5 pt-5 pb-7 font-mono text-[13px] leading-7 text-[#b9d3c4] md:mx-8 md:text-sm md:leading-8">
      <p className="text-white">
        <span className="text-[#5fd394]">$</span> keyvault pull --env staging
      </p>
      <p>Decrypting 20 secrets on this machine</p>
      <p>Wrote .env.local</p>
      <p className="mt-2 text-white">
        <span className="text-[#5fd394]">$</span> bun dev
      </p>
    </div>
  );
}

export function FeaturesSection() {
  return (
    <section
      id="features"
      className="scroll-mt-20 px-3 pt-28 md:px-6 md:pt-40"
    >
      <div className="mx-auto max-w-[1280px]">
        <SectionHeading
          title="Everything .env files never did"
          description="Decide who can open production, see who changed what, and set up a new teammate without anyone asking for “the file” in a group chat."
        />
        <div className="mt-10 grid gap-3 md:mt-14 md:gap-4 lg:grid-cols-12">
          <Tile
            className="lg:col-span-7"
            title="Production is closed by default"
            description="Give each person access per environment. Nobody sees production secrets until someone grants it."
          >
            <AccessMatrix />
          </Tile>
          <Tile
            className="lg:col-span-5"
            title="Paste the whole file"
            description="Drop in an existing .env. Each line becomes its own encrypted secret."
          >
            <EnvFile />
          </Tile>
          <Tile
            className="lg:col-span-5"
            title="See who changed what"
            description="Edits, imports, exports and new members all land in one audit log."
          >
            <AuditTrail />
          </Tile>
          <Tile
            className="lg:col-span-7"
            title="Coming soon: the CLI"
            description="Pull an environment straight into your project. Decryption stays on your machine, so nothing readable crosses the wire."
          >
            <Terminal />
          </Tile>
        </div>
      </div>
    </section>
  );
}
