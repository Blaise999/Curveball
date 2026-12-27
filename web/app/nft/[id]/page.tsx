"use client";
import {use,useState} from 'react';
import {useAccount,useReadContract} from 'wagmi';
import {useQuery} from '@tanstack/react-query';
import {nftAbi,marketAbi} from '@/lib/nft/abi';
import {NFT,MARKET} from '@/lib/nft/config';
import {parseEth,eth,short} from '@/lib/format';
import {ContractButton} from '@/components/ContractButton';
const gateway=(uri:string)=>uri.startsWith('ipfs://')?`${process.env.NEXT_PUBLIC_IPFS_GATEWAY||'https://ipfs.io/ipfs'}/${uri.slice(7)}`:/^https?:\/\//.test(uri)?uri:'';
export default function NftPage({params}:{params:Promise<{id:string}>}){
 const {id}=use(params);const valid=/^[1-9]\d*$/.test(id);const tokenId=valid?BigInt(id):0n;const {address}=useAccount();const [price,setPrice]=useState('');
 const owner=useReadContract({address:NFT,abi:nftAbi,functionName:'ownerOf',args:[tokenId],query:{enabled:valid}});
 const uri=useReadContract({address:NFT,abi:nftAbi,functionName:'tokenURI',args:[tokenId],query:{enabled:valid}});
 const listingId=useReadContract({address:MARKET,abi:marketAbi,functionName:'activeListing',args:[NFT,tokenId],query:{enabled:valid}});
 const listing=useReadContract({address:MARKET,abi:marketAbi,functionName:'listings',args:[listingId.data||0n],query:{enabled:!!listingId.data}});
 const approval=useReadContract({address:NFT,abi:nftAbi,functionName:'getApproved',args:[tokenId],query:{enabled:valid}});
 const meta=useQuery({queryKey:['nftMeta',uri.data],enabled:!!uri.data,queryFn:async()=>{const res=await fetch(gateway(uri.data!));if(!res.ok)throw new Error('Metadata unavailable');return res.json() as Promise<{name?:string;image?:string;description?:string}>;}});
 const l=listing.data;const listed=!!l?.[4];const seller=listed&&address?.toLowerCase()===l![0].toLowerCase();const isOwner=!!address&&!!owner.data&&address.toLowerCase()===owner.data.toLowerCase();const approved=approval.data?.toLowerCase()===MARKET.toLowerCase();const wei=parseEth(price);
 if(!valid)return <p>Invalid NFT ID.</p>;if(owner.error)return <p className="err">NFT could not be loaded. Check the network and token ID.</p>;
 return <main className="split"><div className="panel" style={{padding:20}}>{meta.data?.image&&<img src={gateway(meta.data.image)} alt={meta.data.name||`NFT ${id}`} style={{width:'100%'}}/>}{meta.error&&<p>Metadata could not be loaded.</p>}</div><div className="panel form"><h1>{meta.data?.name||`NFT #${id}`}</h1><p>{meta.data?.description}</p><p>Owner: {owner.data?short(owner.data):'Loading…'}{listed?' (market escrow)':''}</p>
 {listed&&<><p>Price: {eth(l![3],5)} ETH</p><p>Seller: {short(l![0])}</p>{seller?<><ContractButton address={MARKET} abi={marketAbi} fn="cancel" args={[listingId.data!]} label="Cancel listing"/><label>New price (ETH)<input className="field" value={price} onChange={e=>setPrice(e.target.value)}/></label><ContractButton address={MARKET} abi={marketAbi} fn="changePrice" args={[listingId.data!,wei]} label="Update listing price" disabled={wei<=0n}/></>:<ContractButton address={MARKET} abi={marketAbi} fn="buy" args={[listingId.data!]} value={l![3]} label="Buy NFT"/>}</>}
 {!listed&&isOwner&&<><label>Price in ETH<input className="field" value={price} onChange={e=>setPrice(e.target.value)}/></label>{!approved?<ContractButton address={NFT} abi={nftAbi} fn="approve" args={[MARKET,tokenId]} label="Approve marketplace"/>:<ContractButton address={MARKET} abi={marketAbi} fn="list" args={[NFT,tokenId,wei]} label="List NFT" disabled={wei<=0n}/>}</>}
 {!listed&&!isOwner&&<p>This NFT is not listed for sale.</p>}<p className="note">Listing places your NFT in escrow until it sells or you cancel.</p></div></main>;
}
