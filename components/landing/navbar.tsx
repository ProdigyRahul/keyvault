"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import { REPO_URL } from "./links";

const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#security", label: "Security" },
  { href: "#pricing", label: "Pricing" },
  { href: REPO_URL, label: "GitHub", external: true },
];

const external = { target: "_blank", rel: "noopener noreferrer" };

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 border-b bg-background transition-colors duration-200",
        scrolled || open ? "border-border" : "border-transparent"
      )}
    >
      <nav
        aria-label="Main"
        className="mx-auto flex h-16 max-w-[1328px] items-center gap-8 px-4 md:h-[72px] md:px-6"
      >
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Image
            src="/keyvault.svg"
            alt=""
            width={28}
            height={28}
            className="size-7"
            priority
          />
          <span className="text-[19px] font-semibold tracking-tight">
            KeyVault
          </span>
        </Link>

        <ul className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <li key={link.label}>
              <a
                href={link.href}
                {...(link.external && external)}
                className="rounded-md px-3 py-2 text-[15px] text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <Button
            variant="ghost"
            asChild
            className="hidden text-[15px] md:inline-flex"
          >
            <Link href="/sign-in">Sign in</Link>
          </Button>
          <Button
            variant="ink"
            asChild
            className="hidden px-4 text-[15px] md:inline-flex"
          >
            <Link href="/sign-up">Start free</Link>
          </Button>
          <Button
            variant="ghost"
            size="icon-lg"
            className="md:hidden"
            onClick={() => setOpen((current) => !current)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </Button>
        </div>
      </nav>

      {open && (
        <div
          id="mobile-menu"
          className="border-t border-border px-4 pt-2 pb-5 md:hidden"
        >
          <ul>
            {NAV_LINKS.map((link) => (
              <li key={link.label}>
                <a
                  href={link.href}
                  {...(link.external && external)}
                  onClick={() => setOpen(false)}
                  className="flex h-12 items-center text-[17px]"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="outline" size="xl" asChild>
              <Link href="/sign-in">Sign in</Link>
            </Button>
            <Button variant="ink" size="xl" asChild>
              <Link href="/sign-up">Start free</Link>
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
