import {NextResponse} from 'next/server';
import {db,scope} from '@/lib/server/db';
import {serverClient,contractAddress} from '@/lib/server/chain';
export const dynamic='force-dynamic';
export async function GET(){try {
 const client=serverClient();const chain=await client.getChainId();
 const contracts:Record<string,boolean>={};
 const configured:string[]=[];
 for(const n of ['LAUNCHPAD','LENS','NFT','MARKET','VAULT','RAFFLE','PREDICTIONS']){
  const raw=process.env[`NEXT_PUBLIC_${n}`];
  if(!raw||/^0x0{40}$/.test(raw)) continue;
  configured.push(n);
  try{contracts[n]=!!await client.getCode({address:contractAddress(raw)});}catch{contracts[n]=false;}
 }
 const cursor=await db()`SELECT block,updated_at FROM cb_cursor WHERE scope=${scope()}`;
 const ready=chain===client.chain.id&&configured.length>0&&Object.values(contracts).every(Boolean)&&cursor.length>0;
 return NextResponse.json({ready,chain,configured,contracts,indexer:cursor[0]||null,pinningConfigured:!!process.env.PINATA_JWT},{status:ready?200:503});
 }catch{return NextResponse.json({ready:false,error:'Check DATABASE_URL, RPC_URL and migrations'},{status:503});}}
