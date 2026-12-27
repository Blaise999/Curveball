import {NextResponse} from 'next/server';
import {db,scope} from '@/lib/server/db';
import {sameOrigin,rateLimit} from '@/lib/server/security';
import {serverClient,contractAddress} from '@/lib/server/chain';
import {abi} from '@/lib/generated/Raffle';
export async function POST(req:Request){try {
 if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin'},{status:403});
 if(!await rateLimit(req,'free-entry'))return NextResponse.json({error:'Try again later'},{status:429});
 const {nonce,signature}=await req.json();if(typeof nonce!=='string'||typeof signature!=='string')return NextResponse.json({error:'Missing signature'},{status:400});
 const sql=db();const rows=await sql`SELECT * FROM cb_challenges WHERE nonce=${nonce} AND expires_at>now()`;
 if(!rows.length)return NextResponse.json({error:'Challenge expired or used'},{status:400});
 const challenge=rows[0];const round=BigInt(challenge.purpose.split(':')[1]);const client=serverClient();
 if(!await client.verifyMessage({address:challenge.address,message:challenge.message,signature:signature as `0x${string}`}))return NextResponse.json({error:'Invalid signature'},{status:401});
 const [r,block]=await Promise.all([client.readContract({address:contractAddress(process.env.NEXT_PUBLIC_RAFFLE),abi,functionName:'rounds',args:[round]}),client.getBlock()]);
 if(block.timestamp<BigInt(r[0])||block.timestamp>=BigInt(r[1])||Date.now()/1000>=Number(r[1]))return NextResponse.json({error:'Entry period is closed'},{status:400});
 const used=await sql.begin(async tx=>{
 const removed=await tx`DELETE FROM cb_challenges WHERE nonce=${nonce} AND expires_at>now() RETURNING nonce`;
 if(!removed.length)return false;
 await tx`INSERT INTO cb_free_entries(scope,round,address) VALUES(${scope()},${round.toString()},${challenge.address}) ON CONFLICT DO NOTHING`;
 return true;
 });
 return NextResponse.json(used?{ok:true,entries:50}:{error:'Challenge already used'},{status:used?200:409});
 }catch{return NextResponse.json({error:'Could not register entry'},{status:503});}}
