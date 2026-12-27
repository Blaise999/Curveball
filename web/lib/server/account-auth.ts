import { attachWallet } from "./account-wallet-store";
import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { createClient } from '@supabase/supabase-js';
import { db } from './db';
import { socialScope } from './social';
import { SocialError } from '../social/validation';
const digest = (s:string) => createHash('sha256').update(s).digest('hex');
export const authCookie = () => ({httpOnly:true,secure:process.env.APP_ORIGIN?.startsWith('https://') || false,sameSite:'lax' as const,path:'/'});
export async function accountSession() {
 const t=(await cookies()).get('cb_account')?.value;
 if(!t) return null;
 const rows=await db()`SELECT a.id,a.email,a.display_name,w.address FROM cb_account_sessions s JOIN cb_accounts a ON a.id=s.account_id LEFT JOIN cb_account_wallets w ON w.account_id=a.id AND w.scope=s.scope WHERE s.token_hash=${digest(t)} AND s.scope=${socialScope()} AND s.expires_at>now()`;
 return rows[0] || null;
}
export async function closeAccount() {
 const jar=await cookies(),t=jar.get('cb_account')?.value;
 if(t) await db()`DELETE FROM cb_account_sessions WHERE token_hash=${digest(t)} AND scope=${socialScope()}`;
 jar.set('cb_account','',{...authCookie(),maxAge:0});
}
export async function openAccount(user:{id:string;email?:string;user_metadata?:Record<string,any>}) {
 if(!user.id) throw new SocialError('Invalid identity',401);
 const sql=db(),jar=await cookies();
 await closeAccount();
 // Provider subject is authoritative. Never merge accounts by a client-supplied email.
 await sql`INSERT INTO cb_accounts(id,email,display_name) VALUES(${user.id},${user.email || ''},${String(user.user_metadata?.full_name || user.user_metadata?.name || '').slice(0,80)}) ON CONFLICT(id) DO UPDATE SET email=EXCLUDED.email,display_name=EXCLUDED.display_name`;
 const token=randomBytes(32).toString('hex');
 await sql`INSERT INTO cb_account_sessions(token_hash,scope,account_id,expires_at) VALUES(${digest(token)},${socialScope()},${user.id},now()+interval '30 days')`;
 await sql`DELETE FROM cb_account_sessions WHERE expires_at<now()`;
 jar.set('cb_account',token,{...authCookie(),maxAge:2592000});
 // A previous wallet login must not silently become this account's wallet.
 const old=jar.get('cb_session')?.value;
 if(old) await sql`DELETE FROM cb_social_sessions WHERE token_hash=${digest(old)} AND scope=${socialScope()}`;
 jar.set('cb_session','',{...authCookie(),maxAge:0});
}
export async function linkAccountWallet(address:string) {
 const account=await accountSession();
 if(!account) return;
 await attachWallet(db(),socialScope(),account.id,address);
}
export async function supabaseAuth() {
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_ANON_KEY;
 if(!url || !key) throw new SocialError('Email and social sign-in need Supabase Auth setup. Wallet sign-in is available.',503);
 const jar=await cookies();
 const memory=new Map<string,string>();
 return createClient(url,key,{auth:{flowType:'pkce',detectSessionInUrl:false,autoRefreshToken:false,persistSession:true,storage:{
  getItem:(key:string)=>key.endsWith('code-verifier') ? jar.get('cb_pkce')?.value || null : memory.get(key) || null,
  setItem:(key:string,value:string)=>{if(key.endsWith('code-verifier')) jar.set('cb_pkce',value,{...authCookie(),maxAge:600});else memory.set(key,value);},
  removeItem:(key:string)=>{if(key.endsWith('code-verifier')) jar.set('cb_pkce','',{...authCookie(),maxAge:0});else memory.delete(key);}
 }}});
}
