import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Admin | Trove", template: "%s | Admin · Trove" },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body className="min-h-screen bg-background text-foreground antialiased">
        {/* Full admin shell is built in Phase 8. For now, plain wrapper. */}
        {children}
      </body>
    </html>
  );
}
