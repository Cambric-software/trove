"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useTranslations } from "next-intl";
import { formatMoney, bestTierPrice } from "@/lib/money";
import type { PriceTier, ProductVariant } from "@/server/services/campaigns";
import { Share2, Link as LinkIcon } from "lucide-react";

interface BuyBoxProps {
  _campaignSlug: string;
  basePiastres: number;
  shippingPiastres: number;
  tiers: PriceTier[];
  paidUnits: number;
  variants: ProductVariant[];
  _status: string;
  locale: string;
}

/**
 * Buy box component.
 * Desktop: rendered in the right sticky column of the campaign page.
 * Mobile: rendered in a fixed bottom bar (see CampaignPage layout).
 */
export function BuyBox({
  _campaignSlug,
  basePiastres,
  shippingPiastres,
  tiers,
  paidUnits,
  variants,
  _status,
  locale,
}: BuyBoxProps) {
  const t = useTranslations("campaign");
  const tc = useTranslations("checkout");
  const [selectedVariant, setSelectedVariant] = useState<string>(
    variants[0]?.id ?? "",
  );
  const [copied, setCopied] = useState(false);

  const canBuy = ["open", "funded"].includes(_status);
  const currentPrice = bestTierPrice(basePiastres, tiers, paidUnits);
  // totalPiastres used in Phase 5 checkout
  const _totalPiastres = currentPrice + shippingPiastres;

  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function shareWhatsApp() {
    const url = encodeURIComponent(window.location.href);
    const text = encodeURIComponent(
      locale === "ar" ? "شاهد هذا المنتج على تروف 👇" : "Check out this product on Trove 👇",
    );
    window.open(`https://wa.me/?text=${text}%20${url}`, "_blank", "noopener");
  }

  // Group attributes to build selectors
  const attributeKeys = Array.from(
    new Set(variants.flatMap((v) => Object.keys(v.attributes))),
  );

  return (
    <div className="space-y-4">
      {/* Price */}
      <div>
        <span className="text-3xl font-bold text-foreground">
          {formatMoney(currentPrice, locale)}
        </span>
        <span className="ms-2 text-sm text-muted-foreground">
          + {formatMoney(shippingPiastres, locale)} {tc("shipping")}
        </span>
      </div>

      {/* Variant selectors */}
      {attributeKeys.map((attrKey) => {
        const values = Array.from(
          new Set(
            variants
              .filter((v) => v.attributes[attrKey])
              .map((v) => v.attributes[attrKey]),
          ),
        );
        return (
          <div key={attrKey} className="space-y-1.5">
            <p className="text-sm font-medium capitalize text-foreground">{attrKey}</p>
            <div className="flex flex-wrap gap-2">
              {values.map((val) => {
                const matchingVariant = variants.find(
                  (v) => v.attributes[attrKey] === val,
                );
                const isSelected = matchingVariant?.id === selectedVariant;
                return (
                  <button
                    key={val}
                    onClick={() =>
                      matchingVariant && setSelectedVariant(matchingVariant.id)
                    }
                    className={`rounded-md border px-3 py-1.5 text-sm transition-colors min-h-[44px] ${
                      isSelected
                        ? "border-brand bg-brand/10 text-brand"
                        : "border-border text-foreground hover:border-brand/50"
                    }`}
                    aria-pressed={isSelected}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Add to cart */}
      <Button
        className="w-full"
        size="lg"
        disabled={!canBuy || !selectedVariant}
        aria-label={t("addToCart")}
      >
        {canBuy ? t("addToCart") : t("closed")}
      </Button>

      {/* Share */}
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={shareWhatsApp}
          aria-label={t("shareWhatsApp")}
        >
          <Share2 className="h-4 w-4 me-1.5" aria-hidden="true" />
          {t("shareWhatsApp")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={copyLink}
          aria-label={t("copyLink")}
        >
          <LinkIcon className="h-4 w-4 me-1.5" aria-hidden="true" />
          {copied ? t("linkCopied") : t("copyLink")}
        </Button>
      </div>
    </div>
  );
}
