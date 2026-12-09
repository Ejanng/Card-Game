import { ok } from "@/lib/api";
import { storageMode } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok({ storage: storageMode, production: process.env.NODE_ENV === "production" });
}
