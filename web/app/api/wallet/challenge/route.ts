import {NextResponse} from 'next/server';
import {isAddress} from 'viem';
import {db,scope} from '@/lib/server/db';
import {newNonce,rateLimit,sameOrigin} from '@/lib/server/security';
export async function POST(req:Request){try {
 if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin'},{status:403});
 if(!await rateLimit(req,'challenge'))return NextResponse.json({error:'Try again later'},{status:429});
 const {address,round}=await req.json();
 if(!isAddress(address)||!/^\d+$/.test(String(round)))return NextResponse.json({error:'Invalid wallet or round'},{status:400});
 const nonce=newNonce();const expires=new Date(Date.now()+5*60*1000);const purpose=`raffle:${round}`;
 const message=`Curveball free raffle entry\nOrigin: ${process.env.APP_ORIGIN}\nDeployment: ${scope()}\nWallet: ${address.toLowerCase()}\nRound: ${round}\nNonce: ${nonce}\nExpires: ${expires.toISOString()}\nThis signature registers one free entry request. No payment or token approval.`;
 await db()`INSERT INTO cb_challenges(nonce,address,purpose,message,expires_at) VALUES(${nonce},${address.toLowerCase()},${purpose},${message},${expires})`;
 return NextResponse.json({nonce,message});
 }catch{return NextResponse.json({error:'Entry service unavailable'},{status:503});}}
