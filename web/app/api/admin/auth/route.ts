import { NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { createHash, timingSafeEqual } from "crypto";

export const runtime = "nodejs";

const COOKIE = "cb_admin";
const TTL = 60 * 60 * 12;

/**
 * Admin gate. Ported from Aurora's JWT-cookie approach with two weaknesses
 * closed:
 *   - Aurora accepted a plaintext password compared with === and shipped a
 *     hardcoded fallback secret. Here the secret is REQUIRED (throws if unset)
 *     and the password is checked as a SHA-256 hash with a constant-time
 *     compare, so a wrong config fails closed instead of open.
 *
 * Set ADMIN_PASSWORD_SHA256 (hex of sha256(your password)) and SESSION_SECRET.
 */

function secret() {
  const raw = process.env.SESSION_SECRET;
  if (!raw || raw.length < 24) {
    throw new Error("SESSION_SECRET is required and must be at least 24 chars.");
  }
  return new TextEncoder().encode(raw);
}

function sha256Hex(s: string) {
  return createHash("sha256").update(s).digest("hex");
}

function safeEqualHex(a: string, b: string) {
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  if (ab.length !== bb.length || ab.length === 0) return false;
  return timingSafeEqual(ab, bb);
}

export async function GET() {
  try {
    const token = (await cookies()).get(COOKIE)?.value;
    if (!token) return NextResponse.json({ ok: false }, { status: 401 });
    const { payload } = await jwtVerify(token, secret());
    return NextResponse.json({ ok: true, username: payload.username ?? "admin" });
  } catch {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
}

export async function POST(req: Request) {
  const expected = process.env.ADMIN_PASSWORD_SHA256;
  if (!expected) {
    return NextResponse.json(
      { error: "Admin login isn't configured. Set ADMIN_PASSWORD_SHA256." },
      { status: 501 }
    );
  }

  const { password } = (await req.json()) as { password?: string };
  if (!password) return NextResponse.json({ error: "Password required." }, { status: 400 });

  if (!safeEqualHex(sha256Hex(password), expected.toLowerCase())) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  const token = await new SignJWT({ role: "admin", username: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${TTL}s`)
    .sign(secret());

  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: TTL,
    path: "/",
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  (await cookies()).delete(COOKIE);
  return NextResponse.json({ ok: true });
}
