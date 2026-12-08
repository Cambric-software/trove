import type { Metadata } from "next";
import { getSetting } from "@/server/services/settings";

export const metadata: Metadata = { title: "Under Maintenance | Trove" };

export default async function MaintenancePage() {
  const whatsapp = await getSetting<string>("whatsapp_number", "");
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen bg-background flex items-center justify-center p-6 font-sans antialiased">
        <div className="text-center space-y-6 max-w-md">
          <div className="text-6xl" role="img" aria-label="Under maintenance">🔧</div>
          <h1 className="text-2xl font-bold text-foreground">نحن نعمل على تحسين الموقع</h1>
          <p className="text-muted-foreground">We&apos;ll be back soon. سنعود قريباً.</p>
          {whatsapp && (
            <a
              href={`https://wa.me/${whatsapp}`}
              className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand/90"
              target="_blank"
              rel="noopener noreferrer"
            >
              واتساب · WhatsApp
            </a>
          )}
        </div>
      </body>
    </html>
  );
}
