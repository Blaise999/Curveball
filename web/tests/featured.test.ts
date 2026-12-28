import {test} from 'node:test';
import assert from 'node:assert/strict';
import {featuredArt, artURL} from '../lib/nft/basepaint';
import snapshot from '../lib/nft/basepaint.json';

test('BasePaint uses verified metadata and isolates individual failures', async t=>{
 t.mock.method(globalThis,'fetch',async (url:string)=>{
  const day=Number(url.split('/').pop());
  if(day===115) throw new Error('offline');
  return Response.json({
   tokenId:day===114?'100':String(day),
   image:day===113?'https://example.org/unrelated.png':artURL(day),
   attributes:[{trait_type:'Theme',value:'Updated'}, {trait_type:'Print Run',value:120}, {trait_type:'Contributor Count',value:21}],
  });
 });
 const data=await featuredArt();
 assert.deepEqual(data[0],{day:116,title:'Updated',artists:21,editions:120});
 assert.deepEqual(data.slice(1,4),snapshot.slice(1,4));
 assert.equal(new Set(data.map(d=>d.day)).size,16);
});
