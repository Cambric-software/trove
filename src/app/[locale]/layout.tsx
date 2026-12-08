import type { Metadata } from "next";
import { Cairo, Inter, Noto_Sans_Arabic } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { Toaster } from "@/components/ui/sonner";
import { routing } from "@/i18n/routing";
import type { Locale } from "@/i18n/routing";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { MobileNav } from "@/components/layout/MobileNav";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { SkipLink } from "@/components/layout/SkipLink";
import { getSetting } from "@/server/services/settings";

// ─── Font loading ──────────────────────────────────────────────────────────

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  variable: "--font-cairo",
  display: "swap",
  weight: ["300", "400", "500", "600", "700", "800"],
});

const notoSansArabic = Noto_Sans_Arabic({
  subsets: ["arabic"],
  variable: "--font-noto-arabic",
  display: "swap",
  weight: ["300", "400", "500", "600", "700"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

// ─── Metadata ──────────────────────────────────────────────────────────────

export const metadata: Metadata = {
  title: { default: "Trove", template: "%s | Trove" },
  description: "Premium group-buy, made-to-order e-commerce for Egypt.",
};

// ─── Layout ────────────────────────────────────────────────────────────────

interface LocaleLayoutProps {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const { locale } = await params;

  if (!routing.locales.includes(locale as Locale)) notFound();

  const typedLocale = locale as Locale;
  const isRtl = typedLocale === "ar";
  const messages = await getMessages();

  // Maintenance mode check — redirect/show maintenance page if on
  const maintenance = await getSetting<boolean>("maintenance_mode", false);

  return (
    <html
      lang={typedLocale}
      dir={isRtl ? "rtl" : "ltr"}
      suppressHydrationWarning
      className={`${cairo.variable} ${notoSansArabic.variable} ${inter.variable}`}
    >
      <body className="min-h-screen bg-background text-foreground antialiased flex flex-col">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <NextIntlClientProvider messages={messages} locale={typedLocale}>
            <SkipLink />
            {!maintenance && <AnnouncementBar />}
            {!maintenance && <Header />}
            <main id="main-content" className="flex-1 pb-16 md:pb-0">
              {children}
            </main>
            {!maintenance && <Footer />}
            {!maintenance && <MobileNav />}
          </NextIntlClientProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}
