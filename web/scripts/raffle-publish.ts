import {loadEnvConfig} from '@next/env';import {createWalletClient,http,keccak256,toBytes} from 'viem';import {privateKeyToAccount} from 'viem/accounts';
loadEnvConfig(process.cwd());
const {db,scope}=await import('../lib/server/db');const {serverClient,contractAddress}=await import('../lib/server/chain');const {abi}=await import('../lib/generated/Raffle');
const roundArg=process.argv[2];if(!roundArg||!/^\d+$/.test(roundArg))throw new Error('Usage: npm run raffle:publish -- ROUND [--broadcast]');
const round=BigInt(roundArg),client=serverClient(),address=contractAddress(process.env.NEXT_PUBLIC_RAFFLE),sql=db(),key=scope();
try {
 if(await client.getChainId()!==client.chain.id)throw new Error("RPC chain mismatch");
 const r=await client.readContract({address,abi,functionName:'rounds',args:[round]});
 const finalized=await client.getBlock({blockTag:'finalized'});if(r[1]===0n||finalized.timestamp<BigInt(r[1]))throw new Error('Wait until the entry period end is finalized on-chain');
 const cursor=await sql`SELECT * FROM cb_cursor WHERE scope=${key}`;if(!cursor.length)throw new Error('Run indexer first');
 const block=await client.getBlock({blockNumber:BigInt(cursor[0].block)});if(block.hash!==cursor[0].hash||block.timestamp<BigInt(r[1]))throw new Error('Indexer must catch up on canonical chain');
 const saved=await sql`SELECT data FROM cb_snapshots WHERE scope=${key} AND round=${round.toString()}`;
 let entries:{address:`0x${string}`;weight:number}[];
 if(saved.length)entries=saved[0].data;
 else {
 const volumes=new Map<string,bigint>();
 const trades=await sql`SELECT name,args FROM cb_events WHERE scope=${key} AND contract='LAUNCHPAD' AND name IN ('Bought','Sold') AND ts>=${r[0].toString()} AND ts<${r[1].toString()}`;
 for(const t of trades){const a=t.args;const user=String(t.name==='Bought'?a.buyer:a.seller).toLowerCase();const volume=BigInt(t.name==='Bought'?a.ethIn:a.ethOut)+BigInt(a.fee);volumes.set(user,(volumes.get(user)||0n)+volume);}
 const weights=new Map<string,number>();for(const [a,v]of volumes){const n=v/(10n**17n);if(n>0)weights.set(a,Number(n>50n?50n:n));}
 const free=await sql`SELECT address FROM cb_free_entries WHERE scope=${key} AND round=${round.toString()} AND entered_at<to_timestamp(${r[1].toString()})`;for(const e of free)weights.set(e.address,50);
 entries=[...weights].sort((a,b)=>a[0].localeCompare(b[0])).map(([address,weight])=>({address:address as `0x${string}`,weight}));
 const hash=keccak256(toBytes(JSON.stringify(entries)));
 await sql`INSERT INTO cb_snapshots(scope,round,data,hash) VALUES(${key},${round.toString()},${sql.json(entries)},${hash}) ON CONFLICT DO NOTHING`;
 const canonical=await sql`SELECT data FROM cb_snapshots WHERE scope=${key} AND round=${round.toString()}`;entries=canonical[0].data;
 }
 console.log(JSON.stringify({round:round.toString(),wallets:entries.length,totalEntries:entries.reduce((n,e)=>n+e.weight,0),snapshotURL:`/api/raffle/snapshot?round=${round}`}));
 if(process.argv.includes('--broadcast')) {
  if(r[6]||r[7])throw new Error('Round already requested or resolved');
  const pk=process.env.RAFFLE_PUBLISHER_PRIVATE_KEY;if(!pk)throw new Error('RAFFLE_PUBLISHER_PRIVATE_KEY required for --broadcast');
  const account=privateKeyToAccount(pk as `0x${string}`);const owner=await client.readContract({address,abi,functionName:'owner'});if(owner.toLowerCase()!==account.address.toLowerCase())throw new Error('Publisher must be raffle owner');
  const wallet=createWalletClient({account,chain:client.chain,transport:http(process.env.RPC_URL||process.env.NEXT_PUBLIC_RPC)});
  const count=Number(await client.readContract({address,abi,functionName:'entryCount',args:[round]}));let cumulative=0n;
  if(count>entries.length)throw new Error('On-chain snapshot does not match saved snapshot');
  for(let i=0;i<count;i++){cumulative+=BigInt(entries[i].weight);const row=await client.readContract({address,abi,functionName:'entries',args:[round,BigInt(i)]});if(row[0].toLowerCase()!==entries[i].address||row[1]!==cumulative)throw new Error('On-chain snapshot mismatch');}
  for(let i=count;i<entries.length;i+=100){const batch=entries.slice(i,i+100);const hash=await wallet.writeContract({address,abi,functionName:'appendEntries',args:[round,batch.map(e=>e.address),batch.map(e=>e.weight)]});const receipt=await client.waitForTransactionReceipt({hash});if(receipt.status!=='success')throw new Error('Batch reverted');console.log('Uploaded',i+batch.length,'of',entries.length);}
  console.log('Snapshot uploaded. Verify entries, then requestDraw from the operator console.');
 }else console.log('Snapshot saved. Add --broadcast to submit entries on-chain.');
} finally {await sql.end();}
