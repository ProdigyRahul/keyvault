"use client";

import { useRef, useState } from "react";
import {
  ChevronsLeftRight,
  ChevronsUpDown,
  CreditCard,
  Folder,
  Key,
  LayoutDashboard,
  Plus,
  Settings,
  Table2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CipherField } from "./cipher-field";
import { DB_TABLES, DEMO_SECRETS, DEMO_START } from "./demo-data";
import { useLiveCipher } from "./use-live-cipher";
import styles from "./split-vault.module.css";

const MIN = 10;
const MAX = 90;

const VIEWS = [
  { id: "browser", label: "What you see", split: "calc(100% + 24px)" },
  { id: "split", label: "Both", split: null },
  { id: "database", label: "What we store", split: "-48px" },
] as const;

type View = (typeof VIEWS)[number]["id"];

const NAV = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Projects", icon: Folder, active: true },
  { label: "Team", icon: Users },
  { label: "Access Tokens", icon: Key },
];

const ACCOUNT_NAV = [
  { label: "Settings", icon: Settings },
  { label: "Billing", icon: CreditCard },
];

const ENVIRONMENTS = [
  { name: "Development", color: "#3b82f6" },
  { name: "Staging", color: "#d99a1c" },
  { name: "Production", color: "#32ac67", active: true },
];

function SideItem({
  label,
  icon: Icon,
  active,
}: {
  label: string;
  icon: LucideIcon;
  active?: boolean;
}) {
  return (
    <span className={styles.sideItem} data-active={active}>
      <Icon className="size-4" strokeWidth={1.75} />
      {label}
    </span>
  );
}

export function SplitVault() {
  const windowRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>("split");
  const [split, setSplit] = useState(58);
  const [dragging, setDragging] = useState(false);
  const { value, cipher, onChange, stopDemo } = useLiveCipher();

  const moveTo = (percent: number) => {
    setView("split");
    setSplit(Math.min(MAX, Math.max(MIN, percent)));
  };

  const dragTo = (clientX: number) => {
    const box = windowRef.current?.getBoundingClientRect();
    if (box) moveTo(((clientX - box.left) / box.width) * 100);
  };

  const onGripKeyDown = (event: React.KeyboardEvent) => {
    const step = event.shiftKey ? 10 : 2;
    const next = {
      ArrowLeft: split - step,
      ArrowDown: split - step,
      ArrowRight: split + step,
      ArrowUp: split + step,
      Home: MIN,
      End: MAX,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    moveTo(next);
  };

  const position = VIEWS.find((v) => v.id === view)?.split ?? `${split}%`;

  return (
    <div className="relative isolate overflow-hidden rounded-2xl bg-vault text-vault-ink md:rounded-3xl">
      <CipherField className="absolute inset-0 -z-10 size-full font-mono" />

      <div className="flex flex-col gap-3 px-3 pt-3 md:flex-row md:items-center md:justify-between md:gap-6 md:px-[72px] md:py-5">
        <p className="order-2 text-sm font-medium text-pretty md:order-none md:text-[15px]">
          Type in the first row. It’s encrypted right here, in your browser.
        </p>
        <div
          role="group"
          aria-label="Choose a view of the same secrets"
          className="flex shrink-0 rounded-[10px] bg-vault-ink p-1 text-sm font-medium"
        >
          {VIEWS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={view === option.id}
              onClick={() => setView(option.id)}
              className={cn(
                "h-9 flex-1 rounded-md px-3.5 whitespace-nowrap transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-white md:h-8 md:flex-none",
                view === option.id
                  ? "bg-vault text-vault-ink"
                  : "text-[#b9d3c4] hover:text-white"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 h-[406px] px-3 md:mt-0 md:h-[508px] md:px-[72px]">
        <div
          ref={windowRef}
          className={styles.window}
          data-dragging={dragging || undefined}
          style={{ "--split": position } as React.CSSProperties}
        >
          {/* Your browser */}
          <div className={cn(styles.layer, styles.browser)}>
            <div className={styles.titlebar}>
              <span className={styles.titleLeft}>Your browser</span>
            </div>
            <div className={styles.body}>
              <div className={styles.side} aria-hidden>
                <span className={styles.org}>
                  Northwind
                  <ChevronsUpDown className="ml-auto size-3.5 text-[#5b7166]" />
                </span>
                {NAV.map((item) => (
                  <SideItem key={item.label} {...item} />
                ))}
                <span className={styles.sideFoot}>
                  {ACCOUNT_NAV.map((item) => (
                    <SideItem key={item.label} {...item} />
                  ))}
                </span>
              </div>
              <div className="min-w-0">
                <div className={styles.head} aria-hidden>
                  <span className="text-[17px] font-semibold tracking-tight">
                    payments-api
                  </span>
                  <span className={cn(styles.onlyWide, "gap-1 text-[13px]")}>
                    {ENVIRONMENTS.map((env) => (
                      <span
                        key={env.name}
                        className={cn(
                          "inline-flex h-8 items-center gap-2 rounded-md px-2.5",
                          env.active
                            ? "bg-[#e3ede7] font-medium"
                            : "text-[#5b7166]"
                        )}
                      >
                        <span
                          className="size-2 rounded-full"
                          style={{ background: env.color }}
                        />
                        {env.name}
                      </span>
                    ))}
                  </span>
                  <span
                    className={cn(
                      styles.onlyWide,
                      "ml-auto h-8 items-center gap-1.5 rounded-md bg-[#17713f] px-3 text-[13px] font-medium text-white"
                    )}
                  >
                    <Plus className="size-4" />
                    Add secrets
                  </span>
                </div>
                <div className={styles.columns} aria-hidden>
                  <span>Key</span>
                  <span>Value</span>
                  <span className="text-right">Updated</span>
                </div>
                <div className={cn(styles.row, styles.live)}>
                  <label htmlFor="hero-demo-secret" className={styles.rowKey}>
                    <span className="sr-only">
                      Try it. Type a secret to see it encrypted.{" "}
                    </span>
                    {DEMO_START.key}
                  </label>
                  <span className={styles.field} data-sentry-block>
                    <input
                      id="hero-demo-secret"
                      name="demo"
                      className={styles.input}
                      value={value}
                      onChange={(event) => onChange(event.target.value)}
                      onFocus={stopDemo}
                      maxLength={120}
                      autoComplete="off"
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      data-1p-ignore
                      data-lpignore="true"
                    />
                  </span>
                  <span className={styles.meta} aria-hidden>
                    {DEMO_START.updated}
                  </span>
                </div>
                <div aria-hidden>
                  {DEMO_SECRETS.map((secret) => (
                    <div key={secret.key} className={styles.row}>
                      <span className={styles.rowKey}>{secret.key}</span>
                      <span>{secret.value}</span>
                      <span className={styles.meta}>{secret.updated}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Our database */}
          <div className={styles.edge} aria-hidden />
          <div className={cn(styles.layer, styles.database)} aria-hidden>
            <div className={styles.titlebar}>
              <span className={styles.titleRight}>Our database</span>
            </div>
            <div className={styles.body}>
              <div className={styles.side}>
                {DB_TABLES.map((table) => (
                  <span
                    key={table}
                    className={styles.sideItem}
                    data-active={table === "Secret" || undefined}
                  >
                    <Table2 className="size-3.5" strokeWidth={1.75} />
                    {table}
                  </span>
                ))}
              </div>
              <div className="min-w-0">
                <div
                  className={cn(
                    styles.head,
                    "justify-end font-mono text-[13px] text-[#7f9c8c]"
                  )}
                >
                  <span className={cn(styles.onlyWide, "gap-[1ch]")}>
                    SELECT * FROM <span className="text-[#e6f5ec]">Secret</span>
                  </span>
                </div>
                <div className={styles.columns}>
                  <span>key</span>
                  <span className={styles.cipherLabel}>encryptedValue</span>
                  <span />
                  <span>encryptedValueIV</span>
                </div>
                <div className={cn(styles.row, styles.live)}>
                  <span className={styles.rowKey}>{DEMO_START.key}</span>
                  <span className={styles.cipher} data-sentry-block>
                    {cipher.encryptedValue}
                  </span>
                  <span className={styles.meta}>{cipher.iv}</span>
                </div>
                {DEMO_SECRETS.map((secret) => (
                  <div key={secret.key} className={styles.row}>
                    <span className={styles.rowKey}>{secret.key}</span>
                    <span className={styles.cipher}>
                      {secret.encryptedValue}
                    </span>
                    <span className={styles.meta}>{secret.iv}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div
            role="slider"
            tabIndex={0}
            aria-label="Slide between your browser and our database"
            aria-valuemin={MIN}
            aria-valuemax={MAX}
            aria-valuenow={Math.round(split)}
            aria-valuetext={`${Math.round(split)}% your browser`}
            className={styles.grip}
            onKeyDown={onGripKeyDown}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragging(true);
            }}
            onPointerMove={(event) => {
              if (dragging) dragTo(event.clientX);
            }}
            onLostPointerCapture={() => setDragging(false)}
          >
            <span className={styles.knob}>
              <ChevronsLeftRight className="size-4" strokeWidth={2.25} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
