"use client";
import {useState} from 'react';
import {useAccount,useReadContract} from 'wagmi';
import {formatEther,zeroAddress} from 'viem';
import {abi} from '@/lib/generated/Predictions';
import {PREDICTIONS} from '@/lib/features';
import {parseEth} from '@/lib/format';
import {ContractButton} from '@/components/ContractButton';
function MatchCard({id}:{id:bigint}){
 const {address}=useAccount();const [amount,setAmount]=useState('0.01');
 const match=useReadContract({address:PREDICTIONS,abi,functionName:'matches',args:[id]});const pick=useReadContract({address:PREDICTIONS,abi,functionName:'picks',args:[id,address||zeroAddress]});const m=match.data;
 if(!m)return null;
 const closed=Math.floor(Date.now()/1000)>=Number(m[2]);const wei=m[4]?parseEth(amount):0n;
 return <section className="panel form"><h2>#{id.toString()} · {m[4]?'Staked':'Free'} prediction</h2><p>Which token graduates first?</p><p>A: <a href={`/token/${m[0]}`}>{m[0]}</a><br/>B: <a href={`/token/${m[1]}`}>{m[1]}</a></p><p>Closes {new Date(Number(m[2])*1000).toUTCString()} · expires {new Date(Number(m[3])*1000).toUTCString()}</p><p>{m[4]?`Pool: ${formatEther(m[7]+m[8])} ETH`:`Sponsored prize: ${formatEther(m[6])} ETH`}</p>
 {m[4]&&<label>Stake in ETH<input className="field" value={amount} onChange={e=>setAmount(e.target.value)} inputMode="decimal"/></label>}
 {m[5]===0?<div className="feature-actions"><ContractButton address={PREDICTIONS} abi={abi} fn="predict" args={[id,1]} value={wei} label="Pick A" disabled={closed||!!pick.data?.[0]||(m[4]&&wei===0n)}/><ContractButton address={PREDICTIONS} abi={abi} fn="predict" args={[id,2]} value={wei} label="Pick B" disabled={closed||!!pick.data?.[0]||(m[4]&&wei===0n)}/><ContractButton address={PREDICTIONS} abi={abi} fn="settle" args={[id]} label="Settle result" disabled={!closed}/></div>:<><p>Result: {m[5]===3?'Void — stakes refundable':m[5]===1?'A wins':'B wins'}</p><ContractButton address={PREDICTIONS} abi={abi} fn="claimMatch" args={[id]} label={m[5]===3?'Claim refund':'Claim payout'} disabled={!pick.data?.[0]||pick.data?.[2]}/></>}
 {!!pick.data?.[0]&&<p>Your pick: {pick.data[0]===1?'A':'B'}</p>}</section>;
}
export default function PredictionsPage(){const count=useReadContract({address:PREDICTIONS,abi,functionName:'matchCount'});const [page,setPage]=useState(0);const total=Number(count.data||0n);const ids=Array.from({length:Math.min(10,Math.max(0,total-page*10))},(_,i)=>BigInt(total-page*10-i));return <main><h1>Graduation predictions</h1><p>One pick per wallet, locked after submission. Picks close immediately when a token graduates. Results are settled from on-chain graduation records. Same-second ties and expired matches are void. Staked matches can lose your stake.</p><a href="/community">View free prediction leaderboard</a><div className="feature-grid">{ids.map(id=><MatchCard key={id.toString()} id={id}/>)}</div>{!total&&<p>No matches yet.</p>}<div className="feature-actions"><button className="btn btn-quiet" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Newer</button><button className="btn btn-quiet" disabled={(page+1)*10>=total} onClick={()=>setPage(p=>p+1)}>Older</button></div></main>;}
