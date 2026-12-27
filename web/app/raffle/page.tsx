"use client";
import {useState} from 'react';
import {useAccount,useReadContract,useSignMessage} from 'wagmi';
import {formatEther,zeroAddress} from 'viem';
import {abi} from '@/lib/generated/Raffle';
import {RAFFLE} from '@/lib/features';
import {ContractButton} from '@/components/ContractButton';
export default function RafflePage(){
 const {address}=useAccount();const {signMessageAsync}=useSignMessage();const [status,setStatus]=useState(''),[busy,setBusy]=useState(false),[selected,setSelected]=useState('');
 const count=useReadContract({address:RAFFLE,abi,functionName:'roundCount'});const id=/^\d+$/.test(selected)?BigInt(selected):count.data||0n;
 const round=useReadContract({address:RAFFLE,abi,functionName:'rounds',args:[id]});
 const owed=useReadContract({address:RAFFLE,abi,functionName:'claimable',args:[address||zeroAddress]});
 const r=round.data;const now=Math.floor(Date.now()/1000);const open=!!r&&now>=Number(r[0])&&now<Number(r[1]);
 async function freeEntry(){setBusy(true);setStatus('');try{
  const res=await fetch('/api/wallet/challenge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({address,round:id.toString()})});const c=await res.json();if(!res.ok)throw new Error(c.error);
  const signature=await signMessageAsync({message:c.message});const entry=await fetch('/api/raffle/entry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nonce:c.nonce,signature})});const result=await entry.json();if(!entry.ok)throw new Error(result.error);
  setStatus('Registered for 50 free entries. Your wallet needs no ETH to register.');
 }catch(e){setStatus(e instanceof Error?e.message:'Entry failed');}finally{setBusy(false);}}
 return <main className="panel form"><h1>Weekly raffle</h1><p>Trade volume earns one entry per 0.1 ETH, up to 50 entries per wallet. You can also register for 50 entries for free with a wallet signature. The combined cap is 50.</p>
 <label>Round (blank for latest)<input className="field" value={selected} onChange={e=>setSelected(e.target.value)} inputMode="numeric"/></label>
 {r&&r[1]>0?<><h2>Round #{id.toString()} · {formatEther(r[2])} ETH prize</h2><p>{new Date(Number(r[0])*1000).toUTCString()} – {new Date(Number(r[1])*1000).toUTCString()}</p><p>{r[7]?r[5]===zeroAddress?'Cancelled: no entries':`Winner: ${r[5]}`:r[6]?'Waiting for verifiable randomness':open?'Entries open':'Waiting for entry snapshot'}</p><button className="btn btn-buy" onClick={freeEntry} disabled={!address||!open||busy}>{busy?'Registering…':'Enter free — sign message'}</button></>:<p>No round is open yet.</p>}
 {status&&<p role="status">{status}</p>}<p>Available prize: {formatEther(owed.data||0n)} ETH</p><ContractButton address={RAFFLE} abi={abi} fn="claim" label="Claim prize" disabled={!owed.data}/>
 <p className="note">The operator publishes eligibility before requesting randomness. Wallet caps do not prevent one person from using multiple wallets. Official eligibility rules must be published for each campaign.</p></main>;
}
