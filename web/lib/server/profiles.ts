import { db, scope } from "./db";
export type IndexedEvent = {contract:string;name:string;args:Record<string,string>;ts:number;block:string;tx:string;log_index:number};
type Person={address:string;volume:bigint;trades:number;launches:number;mints:number;graduations:number;whale:boolean;days:Set<number>;lastActionAt:number;correct:number;resolved:number;freeCorrect:number;freeResolved:number};
export function aggregate(events:IndexedEvent[], now=Math.floor(Date.now()/1000)) {
 const people=new Map<string,Person>(); const creators=new Map<string,string>(); const referrals=new Map<string,string>();
 const picks=new Map<string,{user:string;side:number}[]>(); const modes=new Map<string,boolean>();
 const person=(a:string)=>{const address=a.toLowerCase(); if(!people.has(address)) people.set(address,{address,volume:0n,trades:0,launches:0,mints:0,graduations:0,whale:false,days:new Set(),lastActionAt:0,correct:0,resolved:0,freeCorrect:0,freeResolved:0});return people.get(address)!;};
 const action=(p:Person,ts:number)=>{p.days.add(Math.floor(ts/86400));p.lastActionAt=Math.max(p.lastActionAt,ts);};
 for(const e of events) {
  const a=e.args;const ts=Number(e.ts);
  if(e.contract==='LAUNCHPAD') {
   if(e.name==='ReferrerSet') referrals.set(a.user.toLowerCase(),a.referrer.toLowerCase());
   if(e.name==='TokenCreated') {creators.set(a.token.toLowerCase(),a.creator.toLowerCase());const p=person(a.creator);p.launches++;}
   if(e.name==='Graduated') {const owner=creators.get(a.token.toLowerCase());if(owner)person(owner).graduations++;}
   if(e.name==='Bought'||e.name==='Sold') {
    const user=e.name==='Bought'?a.buyer:a.seller;const p=person(user);
    const volume=BigInt(e.name==='Bought'?a.ethIn:a.ethOut)+BigInt(a.fee);
    p.volume+=volume;p.trades++;if(e.name==='Bought'&&volume>10n**18n)p.whale=true;action(p,ts);
    const ref=referrals.get(user.toLowerCase());if(ref&&ref!==user.toLowerCase())action(person(ref),ts);
   }
  }
  if(e.contract==='NFT'&&e.name==='Created'){const p=person(a.creator);p.mints++;action(p,ts);}
  if(e.contract==='PREDICTIONS') {
   if(e.name==='MatchOpened') modes.set(a.id,String(a.staked)==='true');
   if(e.name==='Picked'){const list=picks.get(a.id)||[];list.push({user:a.user,side:Number(a.side)});picks.set(a.id,list);person(a.user);}
   if(e.name==='Settled'&&Number(a.result)!==3) for(const pick of picks.get(a.id)||[]){const p=person(pick.user);p.resolved++;if(pick.side===Number(a.result))p.correct++;if(!modes.get(a.id)){p.freeResolved++;if(pick.side===Number(a.result))p.freeCorrect++;}}
  }
 }
 return [...people.values()].map(p=>{
  const days=[...p.days].sort((a,b)=>a-b);let run=0,longestStreak=0;
  for(let i=0;i<days.length;i++){run=i>0&&days[i]===days[i-1]+1?run+1:1;longestStreak=Math.max(run,longestStreak);}
  const currentStreak=days.length&&days.at(-1)!>=Math.floor(now/86400)-1?run:0;
  const tier=p.volume>=50n*10n**18n?'Diamond':p.volume>=10n*10n**18n?'Gold':p.volume>=10n**18n?'Silver':'Bronze';
  return {address:p.address,volumeWei:p.volume.toString(),tier,trades:p.trades,launches:p.launches,mints:p.mints,graduatedCount:p.graduations,currentStreak,longestStreak,lastActionAt:p.lastActionAt,correct:p.correct,resolved:p.resolved,freeCorrect:p.freeCorrect,freeResolved:p.freeResolved,
   badges:[p.mints>0&&'First Mint',p.launches>0&&'First Launch',p.graduations>0&&'Grad Day',p.whale&&'Whale Entry',p.graduations>=3&&'Serial Creator',p.trades>=100&&'Century'].filter(Boolean)};
 }).sort((a,b)=>BigInt(a.volumeWei)>BigInt(b.volumeWei)?-1:BigInt(a.volumeWei)<BigInt(b.volumeWei)?1:a.address.localeCompare(b.address));
}
export async function indexedEvents(){return await db()`SELECT * FROM cb_events WHERE scope=${scope()} ORDER BY block,log_index` as unknown as IndexedEvent[];}
export async function profiles(){return aggregate(await indexedEvents());}
