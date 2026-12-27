"use client";
import {useState} from 'react';
import {useAccount,useReadContract} from 'wagmi';
import {zeroAddress,formatEther} from 'viem';
import {abi} from '@/lib/generated/FeeVault';
import {VAULT} from '@/lib/features';
import {parseEth} from '@/lib/format';
import {ContractButton} from '@/components/ContractButton';
export default function VaultPage(){
 const {address}=useAccount();const user=address||zeroAddress;const [amount,setAmount]=useState('');
 const total=useReadContract({address:VAULT,abi,functionName:'totalDeposited'});
 const shares=useReadContract({address:VAULT,abi,functionName:'shares',args:[user]});
 const pending=useReadContract({address:VAULT,abi,functionName:'pending',args:[user]});
 const wei=parseEth(amount);
 return <main className="panel form"><h1>Fee-share vault</h1><p>Deposit ETH to receive a proportional share of the platform fees routed to this vault. Rewards vary with trading activity.</p>
 <div className="rows"><p>Total deposited: {formatEther(total.data||0n)} ETH</p><p>Your deposit: {formatEther(shares.data||0n)} ETH</p><p>Your rewards: {formatEther(pending.data||0n)} ETH</p></div>
 <label>ETH amount<input className="field" value={amount} onChange={e=>setAmount(e.target.value)} inputMode="decimal"/></label>
 <div className="feature-actions"><ContractButton address={VAULT} abi={abi} fn="deposit" value={wei} label="Deposit ETH" disabled={wei<=0n}/><ContractButton address={VAULT} abi={abi} fn="withdraw" args={[wei]} label="Withdraw deposit" disabled={wei<=0n||wei>(shares.data||0n)}/><ContractButton address={VAULT} abi={abi} fn="claim" label="Claim rewards" disabled={!pending.data}/></div>
 <p className="note">Deposits can be withdrawn separately from rewards. This vault does not promise a fixed return. Contract risk applies to deposited funds.</p></main>;
}
