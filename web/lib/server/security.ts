import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';
import {db} from './db';
export function cronAuthorized(req:Request) {
 const secret=process.env.CRON_SECRET;const actual=req.headers.get('authorization')||'';
 if(!secret||secret.length<32)return false;
 const a=Buffer.from(actual),b=Buffer.from(`Bearer ${secret}`);
 return a.length===b.length&&timingSafeEqual(a,b);
}
export function sameOrigin(req:Request){const origin=req.headers.get('origin');return !!process.env.APP_ORIGIN&&origin===new URL(process.env.APP_ORIGIN).origin;}
export async function rateLimit(req:Request, action:string, limit=20) {
 const ip=req.headers.get('x-forwarded-for')?.split(',')[0].trim()||'unknown';
 const key=createHash('sha256').update(action+ip).digest('hex');const sql=db();
 const rows=await sql`INSERT INTO cb_rate_limits(key,hits,expires_at) VALUES(${key},1,now()+interval '1 hour') ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN cb_rate_limits.expires_at<now() THEN 1 ELSE cb_rate_limits.hits+1 END,expires_at=CASE WHEN cb_rate_limits.expires_at<now() THEN now()+interval '1 hour' ELSE cb_rate_limits.expires_at END RETURNING hits`;
 return rows[0].hits<=limit;
}
export function newNonce(){return randomBytes(24).toString('hex');}
