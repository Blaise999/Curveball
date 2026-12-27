import { db } from "./db";
import { SocialError } from "../social/validation";
export async function attachWallet(sql:ReturnType<typeof db>,scope:string,accountId:string,address:string) {

 try {
  await sql`INSERT INTO cb_account_wallets(scope,account_id,address) VALUES(${scope},${accountId},${address}) ON CONFLICT(scope,account_id) DO UPDATE SET address=CASE WHEN cb_account_wallets.address=EXCLUDED.address THEN EXCLUDED.address ELSE cb_account_wallets.address END`;
  const row=(await sql`SELECT address FROM cb_account_wallets WHERE scope=${scope} AND account_id=${accountId}`)[0];
  if(row.address!==address) throw new SocialError('This account already has a different wallet. Sign out to use a separate wallet profile.',409);
 } catch(e) {
  if((e as {code?:string}).code==='23505') throw new SocialError('This wallet is linked to another account. Sign in to that account instead.',409);
  throw e;
 }
}
