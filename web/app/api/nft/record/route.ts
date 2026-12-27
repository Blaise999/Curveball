import {NextResponse} from 'next/server';
import {parseEventLogs} from 'viem';
import {nftAbi,marketAbi} from '@/lib/nft/abi';
import {serverClient,contractAddress} from '@/lib/server/chain';
// Receipt verification gives immediate feedback. The scheduled indexer persists
// these events only after the confirmation window; the browser cannot create sales.
export async function POST(req:Request){try{
 const {txHash,kind}=await req.json();if(typeof txHash!=='string'||!/^0x[0-9a-fA-F]{64}$/.test(txHash)||!['mint','sale'].includes(kind))return NextResponse.json({error:'Invalid transaction or kind'},{status:400});
 const client=serverClient();const receipt=await client.getTransactionReceipt({hash:txHash as `0x${string}`});if(receipt.status!=='success')return NextResponse.json({error:'Transaction reverted'},{status:422});
 const expected=contractAddress(kind==='mint'?process.env.NEXT_PUBLIC_NFT:process.env.NEXT_PUBLIC_MARKET);
 const events=kind==='mint'?parseEventLogs({abi:nftAbi,eventName:'Created',logs:receipt.logs}):parseEventLogs({abi:marketAbi,eventName:'Sold',logs:receipt.logs});
 if(!events.some(e=>e.address.toLowerCase()===expected.toLowerCase()))return NextResponse.json({error:'No matching event from the configured contract'},{status:422});
 return NextResponse.json({ok:true,txHash,indexing:'Scheduled after block confirmations'});
 }catch{return NextResponse.json({error:'Receipt unavailable; retry after confirmation'},{status:503});}}
