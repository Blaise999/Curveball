import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { accountSession,openAccount,closeAccount,supabaseAuth,authCookie } from '@/lib/server/account-auth';
import { sessionAddress,closeSession } from '@/lib/server/social-auth';
import { sameOrigin,rateLimit } from '@/lib/server/security';
import { SocialError } from '@/lib/social/validation';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{'Cache-Control':'private, no-store',Vary:'Cookie'}});
export async function GET(req:Request,{params}:{params:Promise<{action:string}>}) {
 try {
  const {action}=await params;
  if(action==='me') {
   const a=await accountSession(),address=await sessionAddress();
   return json({authenticated:!!a || !!address,account:a ? {id:a.id,email:a.email,name:a.display_name,wallet:a.address || null}:null,address,providers:{google:process.env.AUTH_GOOGLE_ENABLED==='true',github:process.env.AUTH_GITHUB_ENABLED==='true',email:!!process.env.SUPABASE_URL && !!process.env.SUPABASE_ANON_KEY}});
  }
  throw new SocialError('Not found',404);
 }catch(e){return json({error:e instanceof SocialError?e.message:'Account service unavailable. Check database setup.'},e instanceof SocialError?e.status:503);}
}
export async function POST(req:Request,{params}:{params:Promise<{action:string}>}) {
 try {
  if(!sameOrigin(req)) throw new SocialError('Open the configured app address to continue',403);
  const {action}=await params;
  if(action==='logout'){await closeAccount();await closeSession();return json({ok:true});}
  if(!await rateLimit(req,'account-'+action,action==='email'?10:30)) throw new SocialError('Too many attempts. Try later.',429);
  const raw=await req.text();if(raw.length>3000) throw new SocialError('Request too large',413);
  let body:any;try{body=JSON.parse(raw);}catch{throw new SocialError('Invalid request');}
  if(!body || typeof body!=='object' || Array.isArray(body)) throw new SocialError('Invalid request');
  const auth=await supabaseAuth();
  if(action==='oauth') {
   const provider=body.provider;
   if(!['google','github'].includes(provider) || process.env['AUTH_'+provider.toUpperCase()+'_ENABLED']!=='true') throw new SocialError('This sign-in provider is not enabled');
   const {data,error}=await auth.auth.signInWithOAuth({provider,options:{redirectTo:new URL('/auth/callback',process.env.APP_ORIGIN!).href,skipBrowserRedirect:true}});
   if(error || !data.url) throw new SocialError('Could not start provider sign-in. Check provider setup.',503);
   return json({url:data.url});
  }
  const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254) throw new SocialError('Enter a valid email');
  if(action==='email') {
   const {error}=await auth.auth.signInWithOtp({email,options:{shouldCreateUser:body.create===true,emailRedirectTo:new URL('/auth/callback',process.env.APP_ORIGIN!).href}});
   if(error) throw new SocialError('Unable to send a code. Check your email, account, or try later.',400);
   return json({ok:true});
  }
  if(action==='verify') {
   if(typeof body.code!=='string' || !/^\d{6,8}$/.test(body.code)) throw new SocialError('Enter the code from your email');
   const {data,error}=await auth.auth.verifyOtp({email,token:body.code,type:'email'});
   if(error || !data.user || !data.session) throw new SocialError('Invalid or expired code. Request another.',401);
   await openAccount(data.user);return json({ok:true});
  }
  throw new SocialError('Not found',404);
 }catch(e){return json({error:e instanceof SocialError?e.message:'Sign-in service unavailable. Check setup and try again.'},e instanceof SocialError?e.status:503);}
}
