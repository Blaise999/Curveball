import {test} from 'node:test';import assert from 'node:assert/strict';
import {aggregate,type IndexedEvent} from '../lib/server/profiles';
import {quoteBuy,quoteSell,freshReserves,applyBuy} from '../lib/curve';
const user='0x'+'a'.repeat(40),ref='0x'+'b'.repeat(40),token='0x'+'c'.repeat(40);
const event=(name:string,args:Record<string,string>,day:number,contract='LAUNCHPAD'):IndexedEvent=>({name,args,ts:day*86400+100,contract,block:'1',tx:'0x1',log_index:0});
test('gross ETH tier boundary, referral activity, distinct UTC days and permanent milestone badges',()=>{
 const events=[event('ReferrerSet',{user,referrer:ref},1),event('TokenCreated',{token,creator:user},1),event('Bought',{buyer:user,ethIn:'990000000000000000',fee:'10000000000000000'},1),event('Bought',{buyer:user,ethIn:'1',fee:'0'},1),event('Created',{creator:user,tokenId:'1'},2,'NFT'),event('Graduated',{token},2)];
 const p=aggregate(events,3*86400+100).find(p=>p.address===user)!;assert.equal(p.tier,'Silver');assert.equal(p.currentStreak,2);assert.equal(p.longestStreak,2);assert.deepEqual(p.badges,['First Mint','First Launch','Grad Day']);
 assert.equal(aggregate(events,4*86400+100).find(p=>p.address===user)!.currentStreak,0);assert.equal(aggregate(events,2*86400).find(p=>p.address===ref)!.currentStreak,1);
});
test('free prediction leaderboard excludes staked matches and void results',()=>{
 const es=[event('MatchOpened',{id:'1',staked:'false'},1,'PREDICTIONS'),event('Picked',{id:'1',user,side:'1'},1,'PREDICTIONS'),event('Settled',{id:'1',result:'1'},2,'PREDICTIONS'),event('MatchOpened',{id:'2',staked:'true'},1,'PREDICTIONS'),event('Picked',{id:'2',user,side:'2'},1,'PREDICTIONS'),event('Settled',{id:'2',result:'1'},2,'PREDICTIONS'),event('Picked',{id:'3',user,side:'1'},1,'PREDICTIONS'),event('Settled',{id:'3',result:'3'},2,'PREDICTIONS')];const p=aggregate(es)[0];assert.equal(p.freeResolved,1);assert.equal(p.freeCorrect,1);assert.equal(p.resolved,2);
});
test('trade quotes apply each tier, and curve-fill refunds exclude excess payment',()=>{
 for(const fee of [100n,90n,80n,70n]){const r=freshReserves();const buy=quoteBuy(r,10n**18n,fee);assert.equal(buy.fee,10n**18n*fee/10000n);const sell=quoteSell(applyBuy(r,buy.ethNet!,buy.tokensOut),buy.tokensOut,fee);assert(sell.ethOut<10n**18n);assert(sell.gross!<=buy.ethNet!, "full sell must not exceed available curve ETH");const fill=quoteBuy(r,50n*10n**18n,fee);assert(fill.refund>46n*10n**18n);assert(fill.fillsCurve);}
});
