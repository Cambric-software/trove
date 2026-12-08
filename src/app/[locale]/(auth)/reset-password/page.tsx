import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Props { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return { title: t("resetPassword") };
}

export default async function ResetPasswordPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <span className="text-4xl" aria-hidden="true">◆</span>
          <h1 className="text-2xl font-bold">{t("resetPassword")}</h1>
          <p className="text-sm text-muted-foreground">
            {locale === "ar"
              ? "أدخل بريدك الإلكتروني وسنرسل لك رابط إعادة التعيين."
              : "Enter your email and we'll send you a reset link."}
          </p>
        </div>
        <form action="/api/auth/reset-password" method="POST" className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="email">{t("email")}</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <Button type="submit" className="w-full">{t("resetPassword")}</Button>
        </form>
        <p className="text-center text-sm text-muted-foreground">
          <Link href="/login" className="text-brand hover:underline">{t("login")}</Link>
        </p>
      </div>
    </div>
  );
}
