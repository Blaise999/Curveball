import {NextResponse} from 'next/server';
import {isAddress} from 'viem';
import {profiles} from '@/lib/server/profiles';
import {db,scope} from '@/lib/server/db';
export const dynamic='force-dynamic';
export async function GET(_req:Request,{params}:{params:Promise<{address:string}>}) {
 const {address}=await params;if(!isAddress(address))return NextResponse.json({error:'Invalid address'},{status:400});
 try {
 const cursor=await db()`SELECT block,updated_at FROM cb_cursor WHERE scope=${scope()}`;
 if(!cursor.length)return NextResponse.json({error:'Indexer has not run yet'},{status:503});
 const p=(await profiles()).find(p=>p.address===address.toLowerCase())||{address,tier:'Bronze',volumeWei:'0',trades:0,launches:0,mints:0,graduatedCount:0,currentStreak:0,longestStreak:0,badges:[],lastActionAt:0};
 return NextResponse.json({...p,indexedToBlock:String(cursor[0].block),updatedAt:cursor[0].updated_at,feeDiscountActive:true});
 }catch{return NextResponse.json({error:'Reputation database is unavailable'},{status:503});}
}
