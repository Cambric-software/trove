"use client";

import Link from "next/link";
import { usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { Home, Grid3x3, Search, User, ShoppingCart } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/",        icon: Home,         key: "home"    },
  { href: "/browse",  icon: Grid3x3,      key: "browse"  },
  { href: "/search",  icon: Search,       key: "search"  },
  { href: "/account", icon: User,         key: "account" },
  { href: "/cart",    icon: ShoppingCart, key: "cart"    },
] as const;

export function MobileNav() {
  const pathname = usePathname();
  const t = useTranslations("nav");

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-50 md:hidden border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 safe-bottom"
      aria-label="Bottom navigation"
    >
      <ul className="flex items-stretch h-16">
        {NAV_ITEMS.map(({ href, icon: Icon, key }) => {
          const active = pathname === href || (href !== "/" && pathname.startsWith(href));
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                className={cn(
                  "flex flex-col items-center justify-center h-full gap-0.5 text-xs",
                  "transition-colors min-h-[44px]",
                  active
                    ? "text-brand font-medium"
                    : "text-muted-foreground hover:text-foreground",
                )}
                aria-current={active ? "page" : undefined}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{t(key)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
