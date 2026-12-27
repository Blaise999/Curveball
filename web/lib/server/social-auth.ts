import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { accountSession, linkAccountWallet, closeAccount } from "./account-auth";
import { db } from "./db";
import { socialScope } from "./social";
import { SocialError } from "../social/validation";
export const hashToken = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.APP_ORIGIN?.startsWith("https://") || false,
  sameSite: "lax" as const,
  path: "/",
});
export async function sessionAddress() {
  const account = await accountSession();
  if (account) return (account.address as string) || null;
  const token = (await cookies()).get("cb_session")?.value;
  if (!token) return null;
  const rows =
    await db()`SELECT address FROM cb_social_sessions WHERE token_hash=${hashToken(token)} AND scope=${socialScope()} AND expires_at>now()`;
  return (rows[0]?.address as string) || null;
}
export async function requireSession() {
  const a = await sessionAddress();
  if (!a) throw new SocialError("Sign in with your wallet to continue", 401);
  return a;
}
export async function openSession(address: string) {
  await linkAccountWallet(address);
  const jar = await cookies();
  const previous = jar.get("cb_session")?.value;
  const sql = db();
  if (previous)
    await sql`DELETE FROM cb_social_sessions WHERE token_hash=${hashToken(previous)} AND scope=${socialScope()}`;
  const token = randomBytes(32).toString("hex");
  await sql`INSERT INTO cb_social_sessions(token_hash,scope,address,expires_at) VALUES(${hashToken(token)},${socialScope()},${address},now()+interval '30 days')`;
  await sql`DELETE FROM cb_social_sessions WHERE expires_at<now()`;
  jar.set("cb_session", token, { ...cookieOptions(), maxAge: 2592000 });
}
export async function closeSession() {
  await closeAccount();
  const jar = await cookies();
  const token = jar.get("cb_session")?.value;
  if (token)
    await db()`DELETE FROM cb_social_sessions WHERE token_hash=${hashToken(token)}`;
  jar.set("cb_session", "", { ...cookieOptions(), maxAge: 0 });
}
