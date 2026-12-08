import Link from "next/link";
import { LocaleSwitcher } from "./LocaleSwitcher";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { Button } from "@/components/ui/button";
import { Search, ShoppingCart } from "lucide-react";

/** Top navigation bar — rendered as a Server Component. */
export async function Header() {

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center gap-4">
        {/* Logo */}
        <Link
          href="/"
          className="flex items-center gap-2 font-bold text-xl text-foreground shrink-0"
          aria-label="Trove"
        >
          <span className="text-brand">◆</span>
          <span>Trove</span>
        </Link>

        {/* Desktop spacer */}
        <div className="flex-1 hidden md:block" />

        {/* Desktop right actions */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Toolbar">
          <Button variant="ghost" size="icon" aria-label="Search">
            <Search className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Cart">
            <ShoppingCart className="h-5 w-5" />
          </Button>
          <ThemeSwitcher />
          <LocaleSwitcher />
        </nav>

        {/* Mobile right actions */}
        <div className="flex md:hidden items-center gap-1 ms-auto">
          <Button variant="ghost" size="icon" aria-label="Search">
            <Search className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Cart">
            <ShoppingCart className="h-4 w-4" />
          </Button>
          <LocaleSwitcher />
        </div>
      </div>
    </header>
  );
}
