import { useTranslations } from "next-intl";
import { formatMoney, bestTierPrice } from "@/lib/money";
import { type PriceTier } from "@/server/services/campaigns";

interface CampaignPriceTiersProps {
  basePiastres: number;
  tiers: PriceTier[];
  paidUnits: number;
  locale: string;
}

export function CampaignPriceTiers({
  basePiastres,
  tiers,
  paidUnits,
  locale,
}: CampaignPriceTiersProps) {
  const t = useTranslations("campaign");
  const currentBest = bestTierPrice(basePiastres, tiers, paidUnits);

  if (tiers.length === 0) return null;

  const rows = [
    { min_units: 1, unit_price_piastres: basePiastres, label: locale === "ar" ? "السعر الأساسي" : "Base price" },
    ...tiers.map((tier) => ({
      ...tier,
      label: locale === "ar"
        ? `عند ${tier.min_units} وحدة`
        : `At ${tier.min_units} units`,
    })),
  ];

  return (
    <div className="rounded-xl border border-border overflow-hidden">
      <p className="text-xs font-medium text-muted-foreground px-3 py-2 bg-muted/40">
        {t("priceTiers")}
      </p>
      <table className="w-full text-sm" aria-label={t("priceTiers")}>
        <thead className="sr-only">
          <tr>
            <th scope="col">Quantity milestone</th>
            <th scope="col">Price per unit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const isActive = row.unit_price_piastres === currentBest;
            return (
              <tr
                key={i}
                className={`border-t border-border first:border-0 ${isActive ? "bg-brand/5 font-semibold" : ""}`}
              >
                <td className="px-3 py-2 text-muted-foreground">{row.label}</td>
                <td className="px-3 py-2 text-end text-foreground">
                  {formatMoney(row.unit_price_piastres, locale)}
                  {isActive && (
                    <span className="ms-1 text-xs text-brand">
                      {locale === "ar" ? "← الحالي" : "← current"}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
