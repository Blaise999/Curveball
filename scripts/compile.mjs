import fs from 'node:fs';
import path from 'node:path';
import solc from 'solc';
export function compile(extra = {}) {
 const sources = {...extra};
 for(const file of fs.readdirSync('src').filter(f=>f.endsWith('.sol'))) sources['src/'+file]={content:fs.readFileSync('src/'+file,'utf8')};
 const out=JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources,settings:{optimizer:{enabled:true,runs:200},viaIR:true,outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}}),{import:p=>{try{return {contents:fs.readFileSync(path.join('node_modules',p),'utf8')}}catch{return {error:'Import not found: '+p}}}}));
 const errors=(out.errors||[]).filter(e=>e.severity==='error');
 if(errors.length) throw new Error(errors.map(e=>e.formattedMessage).join('\n'));
 return out.contracts;
}
if(path.basename(process.argv[1] || '') === 'compile.mjs') {
 const contracts=compile(); fs.mkdirSync('artifacts',{recursive:true});
 for(const [file, items] of Object.entries(contracts)) if(file.startsWith('src/')) for(const [name,c] of Object.entries(items)) fs.writeFileSync(`artifacts/${name}.json`,JSON.stringify({abi:c.abi,bytecode:'0x'+c.evm.bytecode.object},null,2));
 fs.mkdirSync('web/lib/generated',{recursive:true});
 for(const name of ['Launchpad','FeeVault','Raffle','Predictions','CurveballNFT','CurveballMarket']) {
 const a=JSON.parse(fs.readFileSync(`artifacts/${name}.json`));
 fs.writeFileSync(`web/lib/generated/${name}.ts`,`export const abi = ${JSON.stringify(a.abi,null,2)} as const;\n`);
 }
 console.log('Compiled contracts and generated frontend ABIs.');
}
