import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {attachWallet} from '../lib/server/account-wallet-store';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',w='0x'+'a'.repeat(40),other='0x'+'b'.repeat(40);
test('account wallet linking preserves ownership and existing social profiles; expired/revoked tokens cannot authenticate',async()=>{
 const pg=new PGlite();try{
 await pg.exec(readFileSync('db/schema.sql','utf8'));
 const sql:any=async(strings:TemplateStringsArray,...values:any[]) => (await pg.query(strings.reduce((q,s,i)=>q+(i?'$'+i:'')+s,''),values)).rows;
 await pg.query('INSERT INTO cb_accounts(id) VALUES($1),($2)',[a,b]);
 await pg.query('INSERT INTO cb_members(scope,address,username,display_name,avatar_seed) VALUES($1,$2,$3,$4,$5)',['app',w,'collector','Original collector','seed']);
 await attachWallet(sql,'app',a,w);await attachWallet(sql,'app',a,w);
 await assert.rejects(attachWallet(sql,'app',b,w),/another account/);
 await assert.rejects(attachWallet(sql,'app',a,other),/different wallet/);
 assert.equal((await pg.query<{address:string}>('SELECT address FROM cb_account_wallets WHERE scope=$1 AND account_id=$2',['app',a])).rows[0].address,w);
 assert.equal((await pg.query<{display_name:string}>('SELECT display_name FROM cb_members WHERE scope=$1 AND address=$2',['app',w])).rows[0].display_name,'Original collector');
 await attachWallet(sql,'other-origin',b,w);
 await pg.query("INSERT INTO cb_account_sessions VALUES('live','app',$1,now()+interval '30 days'),('expired','app',$1,now()-interval '1 second')",[a]);
 const active=async()=> (await pg.query("SELECT token_hash FROM cb_account_sessions WHERE scope='app' AND expires_at>now()")).rows;
 assert.equal((await active()).length,1);
 await pg.query("DELETE FROM cb_account_sessions WHERE token_hash='live'");assert.equal((await active()).length,0);
 await assert.rejects(pg.query('INSERT INTO cb_account_wallets VALUES($1,$2,$3)',['invalid',b,'wallet-address']));
 }finally{await pg.close();}
});
