import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";

interface Props { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "account" });
  return { title: t("deleteAccount") };
}

export default async function DeleteAccountPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "account" });

  return (
    <div className="container max-w-md py-12 space-y-6">
      <h1 className="text-2xl font-bold text-destructive">{t("deleteAccount")}</h1>
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 space-y-3">
        <p className="text-sm text-foreground">{t("deleteWarning")}</p>
        <ul className="text-sm text-muted-foreground list-disc list-inside space-y-1">
          <li>{t("deleteKeepsOrders")}</li>
          <li>{t("deleteKeepsPayments")}</li>
          <li>{t("deleteRemovesPII")}</li>
        </ul>
      </div>
      {/* Two-step confirmation form */}
      <form action={`/api/account/delete?locale=${locale}`} method="POST" className="space-y-4">
        <div className="space-y-1">
          <label htmlFor="confirm-delete" className="text-sm font-medium text-foreground">
            {t("typeDeleteToConfirm")}
          </label>
          <input
            id="confirm-delete"
            name="confirm"
            type="text"
            required
            pattern="DELETE"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
            placeholder="DELETE"
          />
        </div>
        <Button type="submit" variant="destructive" className="w-full">
          {t("deleteAccount")}
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">{t("deleteIrreversible")}</p>
    </div>
  );
}
