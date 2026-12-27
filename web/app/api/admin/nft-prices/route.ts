import { NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { cookies } from "next/headers";
import { priceStore, type PriceRow } from "@/lib/admin/store";

export const runtime = "nodejs";

async function requireAdmin() {
  const raw = process.env.SESSION_SECRET;
  if (!raw) return false;
  const token = (await cookies()).get("cb_admin")?.value;
  if (!token) return false;
  try {
    await jwtVerify(token, new TextEncoder().encode(raw));
    return true;
  } catch {
    return false;
  }
}

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ prices: priceStore.all() });
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = (await req.json()) as Partial<PriceRow>;
  if (!b.tokenId) return NextResponse.json({ error: "tokenId required" }, { status: 400 });
  const row = priceStore.upsert({
    tokenId: String(b.tokenId),
    priceEth: Number(b.priceEth ?? 0),
    mintFeeEth: Number(b.mintFeeEth ?? 0),
    listed: !!b.listed,
  });
  return NextResponse.json({ ok: true, row });
}

export async function PUT(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { rows } = (await req.json()) as { rows: PriceRow[] };
  const n = priceStore.bulk(rows ?? []);
  return NextResponse.json({ ok: true, updated: n });
}
