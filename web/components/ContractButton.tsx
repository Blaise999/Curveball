"use client";
import {useState} from 'react';
import {useAccount,usePublicClient,useWriteContract,useSwitchChain} from 'wagmi';
import {useQueryClient} from '@tanstack/react-query';
import {type Abi,isAddress,zeroAddress} from 'viem';
import {chain} from '@/lib/chain';
export function ContractButton({address,abi,fn,args=[],value,label,disabled=false,onDone}:{address:`0x${string}`;abi:Abi;fn:string;args?:readonly unknown[];value?:bigint;label:string;disabled?:boolean;onDone?:()=>void}) {
 const account=useAccount();const client=usePublicClient({chainId:chain.id});const {writeContractAsync}=useWriteContract();const {switchChainAsync}=useSwitchChain();const cache=useQueryClient();
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const configured=isAddress(address)&&address!==zeroAddress;
 async function run(){setBusy(true);setMessage('');try{
  if(account.chainId!==chain.id)await switchChainAsync({chainId:chain.id});
  const hash=await writeContractAsync({address,abi,functionName:fn,args,value,chainId:chain.id});
  setMessage('Confirming…');const receipt=await client!.waitForTransactionReceipt({hash});
  if(receipt.status!=='success')throw new Error('Transaction reverted');
  setMessage('Confirmed');await cache.invalidateQueries();onDone?.();
 }catch(e){setMessage(e instanceof Error?e.message.split('\n')[0]:'Transaction failed');}finally{setBusy(false);}}
 return <div><button className="btn btn-buy" disabled={disabled||busy||!account.isConnected||!configured} onClick={run}>{busy?'Waiting…':!configured?'Not configured':!account.isConnected?'Connect wallet':label}</button>{message&&<p className="small" role="status">{message}</p>}</div>;
}
