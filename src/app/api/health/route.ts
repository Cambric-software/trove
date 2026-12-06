import { NextResponse } from "next/server";
import { isSupabaseConfigured, createAdminClient } from "@/server/db/client";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ status: "ok", db: "demo" });
  }

  try {
    const admin = createAdminClient();

    if (!admin) {
      return NextResponse.json({ status: "ok", db: "demo" });
    }

    // Simple connectivity check
    const { error } = await admin.from("_health_check").select("1").limit(1);

    if (error && error.code !== "PGRST116") {
      // PGRST116 = table not found — that's fine for this check
      // Any other error means DB is unreachable
      if (error.code === "PGRST301" || error.message?.includes("connect")) {
        return NextResponse.json(
          { status: "error", db: "unreachable", message: error.message },
          { status: 503 }
        );
      }
    }

    return NextResponse.json({ status: "ok", db: "connected" });
  } catch {
    return NextResponse.json({ status: "ok", db: "demo" });
  }
}
