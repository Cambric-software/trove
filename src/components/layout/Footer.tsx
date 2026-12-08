import { useTranslations } from "next-intl";
import Link from "next/link";
import { LocaleSwitcher } from "./LocaleSwitcher";

export function Footer() {
  const t = useTranslations("nav");

  const links = [
    { href: "/about",         key: "about"       },
    { href: "/how-it-works",  key: "howItWorks"  },
    { href: "/faq",           key: "faq"         },
    { href: "/terms",         key: "terms"       },
    { href: "/privacy",       key: "privacy"     },
    { href: "/refund-policy", key: "refundPolicy"},
  ] as const;

  return (
    <footer className="border-t border-border bg-surface-raised mt-auto">
      <div className="container py-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          {/* Brand */}
          <div>
            <span className="font-bold text-lg text-foreground">
              <span className="text-brand">◆</span> Trove
            </span>
            <p className="text-sm text-muted-foreground mt-1 max-w-xs">
              {/* Use a static string to avoid a large translation namespace here */}
              Group buying at factory prices.
            </p>
          </div>

          {/* Links */}
          <nav aria-label="Footer navigation">
            <ul className="flex flex-wrap gap-x-4 gap-y-2">
              {links.map(({ href, key }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {t(key as Parameters<typeof t>[0])}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Locale + theme */}
          <div className="flex items-center gap-2">
            <LocaleSwitcher />
          </div>
        </div>

        <p className="text-xs text-muted-foreground mt-6">
          © {new Date().getFullYear()} Trove. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
