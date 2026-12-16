import Image from "next/image";
import Link from "next/link";
import { ContactDialog } from "./contact-dialog";
import { REPO_URL } from "./links";
import { SocialLinks } from "./social-links";

const linkClass =
  "inline-flex min-h-8 items-center rounded-sm text-[15px] text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function Footer() {
  return (
    <footer className="px-4 py-12 md:px-6 md:py-16">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-10 md:flex-row md:justify-between">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Image
              src="/keyvault.svg"
              alt=""
              width={28}
              height={28}
              className="size-7"
            />
            <span className="text-[19px] font-semibold tracking-tight">
              KeyVault
            </span>
          </Link>
          <SocialLinks className="mt-4 -ml-3" />
          <p className="mt-3 text-[15px] text-muted-foreground">
            © {new Date().getFullYear()} KeyVault
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-16 md:gap-x-24">
          <ul className="space-y-1.5">
            <li>
              <a href="#features" className={linkClass}>
                Features
              </a>
            </li>
            <li>
              <a href="#security" className={linkClass}>
                Security
              </a>
            </li>
            <li>
              <a href="#pricing" className={linkClass}>
                Pricing
              </a>
            </li>
          </ul>
          <ul className="space-y-1.5">
            <li>
              <a
                href={REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                Source code
              </a>
            </li>
            <li>
              <Link href="/sign-in" className={linkClass}>
                Sign in
              </Link>
            </li>
            <li>
              <ContactDialog className={linkClass}>Contact</ContactDialog>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
