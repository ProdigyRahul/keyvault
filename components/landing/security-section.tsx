import { REPO_URL } from "./links";
import { SectionHeading } from "./section-heading";

const VISIBLE = [
  { item: "Your email address", why: "So you can sign in" },
  { item: "Organization and project names", why: "Stored as you type them" },
  { item: "Secret names, like DATABASE_URL", why: "Names only, not values" },
  { item: "Who did what, and when", why: "With IP address and browser" },
];

const HIDDEN = [
  { item: "Your master password", why: "It never leaves your browser" },
  { item: "Your vault key", why: "Wrapped with your master password" },
  { item: "Your project keys", why: "Wrapped with a key we can’t open" },
  { item: "The value of any secret", why: "AES-256-GCM ciphertext" },
];

function Ledger({
  title,
  rows,
}: {
  title: string;
  rows: { item: string; why: string }[];
}) {
  return (
    <>
      <h3 className="font-display text-[28px] leading-tight font-medium tracking-[-0.02em] md:text-[34px]">
        {title}
      </h3>
      <ul className="mt-8 md:mt-12">
        {rows.map((row) => (
          <li
            key={row.item}
            className="border-t border-current/15 py-4 md:flex md:min-h-[68px] md:items-center md:justify-between md:gap-6"
          >
            <span className="block text-[17px] font-medium">{row.item}</span>
            <span className="block text-[15px] opacity-75 md:text-right">
              {row.why}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function SecuritySection() {
  return (
    <section
      id="security"
      className="scroll-mt-20 px-3 pt-28 md:px-6 md:pt-40"
    >
      <div className="mx-auto max-w-[1280px]">
        <SectionHeading
          title="Where our view of your vault ends"
          description={
            <>
              Most vaults ask for trust. Here’s where the line sits, and{" "}
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground underline decoration-vault decoration-2 underline-offset-4"
              >
                the code is public
              </a>{" "}
              if you’d rather check.
            </>
          }
        />

        <div className="relative mt-10 grid overflow-hidden rounded-2xl border border-border md:mt-14 md:rounded-3xl lg:grid-cols-2">
          <div className="bg-card p-6 md:p-10 lg:pr-20">
            <Ledger title="We can see" rows={VISIBLE} />
          </div>
          <div className="bg-[#08180f] p-6 text-[#e6f5ec] md:p-10 lg:pl-20">
            <Ledger title="We can’t see" rows={HIDDEN} />
          </div>
          {/* The key cut from the hero, at rest. */}
          <svg
            aria-hidden
            viewBox="0 0 48 400"
            preserveAspectRatio="none"
            className="absolute inset-y-0 left-1/2 hidden h-full w-12 -translate-x-1/2 lg:block"
          >
            <path
              className="fill-card"
              d="M0 0H24V96L40 116V142L28 160V186L44 206V230L24 250V276L36 294V320L24 338V400H0Z"
            />
            <path
              className="fill-[#08180f]"
              d="M48 0H24V96L40 116V142L28 160V186L44 206V230L24 250V276L36 294V320L24 338V400H48Z"
            />
            <path
              fill="none"
              stroke="#32ac67"
              strokeWidth="4"
              vectorEffect="non-scaling-stroke"
              d="M24 0V96L40 116V142L28 160V186L44 206V230L24 250V276L36 294V320L24 338V400"
            />
          </svg>
        </div>

        <p className="mt-6 max-w-[68ch] px-1 text-base leading-relaxed text-pretty text-muted-foreground md:px-0">
          The trade-off is real. If you lose both your master password and your
          recovery key, we can’t get your secrets back for you.
        </p>
      </div>
    </section>
  );
}
