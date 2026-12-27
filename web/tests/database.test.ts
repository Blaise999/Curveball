import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {PGlite} from '@electric-sql/pglite';
test('PostgreSQL migration is repeatable; event keys deduplicate; single-use challenge and entry constraints hold',async()=>{
 const db=new PGlite();try{
 const schema=readFileSync('db/schema.sql','utf8');await db.exec(schema);await db.exec(schema);
 const insert=`INSERT INTO cb_events(scope,block,block_hash,tx,log_index,ts,contract,name,args) VALUES($1,12,'hash','tx',0,100,'NFT','Created',$2) ON CONFLICT DO NOTHING`;
 await db.query(insert,['deployment',JSON.stringify({tokenId:'1',creator:'0xabc'})]);await db.query(insert,['deployment',JSON.stringify({tokenId:'1',creator:'0xabc'})]);const count=await db.query<{count:number}>('SELECT count(*)::int AS count FROM cb_events');assert.equal(count.rows[0].count,1);
 await db.exec("INSERT INTO cb_challenges VALUES ('nonce','wallet','raffle:1','message',now()+interval '5 minutes')");const first=await db.query("DELETE FROM cb_challenges WHERE nonce='nonce' AND expires_at>now() RETURNING nonce");const second=await db.query("DELETE FROM cb_challenges WHERE nonce='nonce' AND expires_at>now() RETURNING nonce");assert.equal(first.rows.length,1);assert.equal(second.rows.length,0);
 await db.exec("INSERT INTO cb_free_entries(scope,round,address) VALUES('deployment',1,'wallet') ON CONFLICT DO NOTHING");await db.exec("INSERT INTO cb_free_entries(scope,round,address) VALUES('deployment',1,'wallet') ON CONFLICT DO NOTHING");const entries=await db.query<{count:number}>('SELECT count(*)::int AS count FROM cb_free_entries');assert.equal(entries.rows[0].count,1);
 }finally{await db.close();}
});
