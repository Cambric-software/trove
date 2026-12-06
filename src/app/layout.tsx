import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Trove",
    template: "%s | Trove",
  },
  description: "Premium group-buy, made-to-order e-commerce for Egypt.",
};

/**
 * Root layout — minimal shell.
 * Locale-specific html attributes (lang, dir) are set in [locale]/layout.tsx.
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
