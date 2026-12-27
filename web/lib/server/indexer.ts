import { decodeEventLog, type Abi } from "viem";
import { db, scope } from "./db";
import { contractAddress, serverClient } from "./chain";
import { abi as launchpad } from "../generated/Launchpad";
import { abi as nft } from "../generated/CurveballNFT";
import { abi as market } from "../generated/CurveballMarket";
import { abi as raffle } from "../generated/Raffle";
import { abi as predictions } from "../generated/Predictions";

export async function indexEvents() {
 const client = serverClient();
 if (await client.getChainId() !== client.chain.id) throw new Error("RPC chain mismatch");
 const sql = db(); const key = scope();
 const configs = [
  ["LAUNCHPAD", launchpad], ["NFT", nft], ["MARKET", market], ["RAFFLE", raffle], ["PREDICTIONS", predictions],
 ] as const;
 const sources: {address:`0x${string}`;start:bigint;abi:Abi;kind:string}[] = [];
 for (const [name, abi] of configs) {
  const raw = process.env[`NEXT_PUBLIC_${name}`];
  if (!raw || /^0x0{40}$/.test(raw)) continue;
  const block = process.env[`${name}_DEPLOY_BLOCK`];
  if (!block || !/^\d+$/.test(block)) throw new Error(`${name}_DEPLOY_BLOCK is required`);
  sources.push({address:contractAddress(raw),start:BigInt(block),abi,kind:name});
 }
 if (!sources.length) throw new Error("No configured deployments");
 const first = sources.reduce((a,b)=>a < b.start ? a : b.start,sources[0].start);
 const confirmationCount = BigInt(process.env.INDEXER_CONFIRMATIONS || "64");
 const latest = await client.getBlockNumber(); const head = latest > confirmationCount ? latest - confirmationCount : 0n;
 const range = BigInt(process.env.INDEXER_BLOCK_RANGE || "2000");
 if (range < 1n || range > 10000n) throw new Error("Invalid INDEXER_BLOCK_RANGE");
 return sql.begin(async tx => {
  const lock = await tx`SELECT pg_try_advisory_xact_lock(hashtext(${key})) AS locked`;
  if (!lock[0].locked) return {busy:true};
  await tx`DELETE FROM cb_challenges WHERE expires_at < now() - interval '1 day'`;
  await tx`DELETE FROM cb_rate_limits WHERE expires_at < now() - interval '1 day'`;
  let rows = [...await tx`SELECT * FROM cb_cursor WHERE scope=${key}`];
  if (rows.length) {
   const block = await client.getBlock({blockNumber:BigInt(rows[0].block)});
   if (block.hash !== rows[0].hash) {
    // A reorg invalidates every derived score. Replay from deployment rather than retaining orphaned badges.
    await tx`DELETE FROM cb_events WHERE scope=${key}`; await tx`DELETE FROM cb_cursor WHERE scope=${key}`; rows=[];
   }
  }
  let from = rows.length ? BigInt(rows[0].block) + 1n : first;
  let processed=0; let cursor=from - 1n;
  const timestamps=new Map<string,{ts:number;hash:string}>();
  for(let batch=0;batch<5 && from<=head;batch++) {
   const to=from+range-1n < head ? from+range-1n : head;
   for(const source of sources) {
    if(source.start>to) continue;
    const logs=await client.getLogs({address:source.address,fromBlock:from>source.start?from:source.start,toBlock:to});
    for(const log of logs) {
     let decoded;
     try { decoded=decodeEventLog({abi:source.abi,data:log.data,topics:log.topics}); } catch { continue; }
     if (!decoded.eventName) continue;
     const blockKey=String(log.blockNumber);
     if(!timestamps.has(blockKey)) { const b=await client.getBlock({blockNumber:log.blockNumber}); timestamps.set(blockKey,{ts:Number(b.timestamp),hash:b.hash}); }
     const b=timestamps.get(blockKey)!;
     if (b.hash !== log.blockHash) throw new Error("Chain changed during indexing; retry");
     const args=JSON.parse(JSON.stringify(decoded.args,(_k,v)=>typeof v==='bigint'?v.toString():v));
     await tx`INSERT INTO cb_events(scope,block,block_hash,tx,log_index,ts,contract,name,args) VALUES(${key},${blockKey},${b.hash},${log.transactionHash},${log.logIndex},${b.ts},${source.kind},${decoded.eventName},${tx.json(args)}) ON CONFLICT DO NOTHING`;
     processed++;
    }
   }
   const end=await client.getBlock({blockNumber:to});
   await tx`INSERT INTO cb_cursor(scope,block,hash) VALUES(${key},${to.toString()},${end.hash}) ON CONFLICT(scope) DO UPDATE SET block=EXCLUDED.block,hash=EXCLUDED.hash,updated_at=now()`;
   cursor=to; from=to+1n;
  }
  return {processed,indexedToBlock:cursor.toString(),targetBlock:head.toString(),caughtUp:cursor>=head};
 });
}
