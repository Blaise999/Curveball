import { NextResponse } from 'next/server';
import { supabaseAuth,openAccount } from '@/lib/server/account-auth';
export const dynamic='force-dynamic';
export async function GET(req:Request) {
 const origin=process.env.APP_ORIGIN;
 if(!origin) return NextResponse.json({error:'APP_ORIGIN is required'}, {status:503});
 try {
  const code=new URL(req.url).searchParams.get('code');
  if(!code) throw new Error('Missing code');
  const auth=await supabaseAuth();
  const {data,error}=await auth.auth.exchangeCodeForSession(code);
  if(error || !data.user || !data.session) throw new Error('Invalid callback');
  await openAccount(data.user);
  return NextResponse.redirect(new URL('/profile',origin));
 }catch{return NextResponse.redirect(new URL('/welcome?error=callback',origin));}
}
