import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["ar", "en"],
  defaultLocale: "ar",
  // Explicit switching only. The root path always resolves to the default
  // locale (Arabic); users change language via the locale switcher.
  // Accept-Language based detection made "/" land on /en for browsers
  // configured in English, which contradicts Arabic-default.
  localeDetection: false,
});

export type Locale = (typeof routing.locales)[number];
