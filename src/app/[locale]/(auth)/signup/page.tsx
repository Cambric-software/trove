import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";

interface Props { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return { title: t("signup") };
}

export default async function SignupPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <span className="text-4xl" aria-hidden="true">◆</span>
          <h1 className="text-2xl font-bold">{t("signup")}</h1>
        </div>

        <Button variant="outline" className="w-full" asChild>
          <a href="/api/auth/google">
            <svg className="me-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            {t("continueWithGoogle")}
          </a>
        </Button>

        <div className="relative">
          <Separator />
          <span className="absolute start-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-background px-2 text-xs text-muted-foreground">
            {locale === "ar" ? "أو" : "or"}
          </span>
        </div>

        <form action="/api/auth/signup" method="POST" className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="full-name">{t("fullName")}</Label>
            <Input id="full-name" name="fullName" type="text" autoComplete="name" required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="email">{t("email")}</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="password">{t("password")}</Label>
            <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="confirm-password">{t("confirmPassword")}</Label>
            <Input id="confirm-password" name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} />
          </div>
          <div className="flex items-start gap-2">
            <Checkbox id="terms" name="terms" required className="mt-0.5" />
            <Label htmlFor="terms" className="text-sm font-normal leading-snug">
              {t("termsConsent")}
            </Label>
          </div>
          <Button type="submit" className="w-full">{t("signup")}</Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          {t("alreadyHaveAccount")}{" "}
          <Link href="/login" className="text-brand font-medium hover:underline">{t("login")}</Link>
        </p>
      </div>
    </div>
  );
}
