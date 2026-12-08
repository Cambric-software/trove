import { getSetting } from "@/server/services/settings";
import { getLocale } from "next-intl/server";

/** Fetches the first active scheduled banner for the top bar. */
export async function AnnouncementBar() {
  const locale = await getLocale();
  const whatsapp = await getSetting<string>("whatsapp_number", "");

  // In demo mode show a trust message
  const textAr = "استرداد تلقائي إذا لم تكتمل الحملة — مضمون 100٪";
  const textEn = "Automatic refund if the campaign doesn't reach its goal — 100% guaranteed";
  const text = locale === "ar" ? textAr : textEn;

  return (
    <div
      className="bg-brand text-white text-center text-xs py-2 px-4"
      role="banner"
    >
      {whatsapp ? (
        <a
          href={`https://wa.me/${whatsapp}`}
          className="underline underline-offset-2 hover:no-underline"
          target="_blank"
          rel="noopener noreferrer"
        >
          {text}
        </a>
      ) : (
        <span>{text}</span>
      )}
    </div>
  );
}
