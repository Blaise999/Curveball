import 'dotenv/config';
import fs from 'node:fs';
import {createPublicClient,createWalletClient,http,isAddress,parseEther} from 'viem';
import {base,baseSepolia} from 'viem/chains';
import {privateKeyToAccount} from 'viem/accounts';

for (const key of ['PRIVATE_KEY','RPC_URL','TREASURY']) if (!process.env[key]) throw new Error(`${key} is required`);
const id=Number(process.env.CHAIN_ID||84532);
if (![8453,84532].includes(id)) throw new Error('Use Base Sepolia (84532) or Base (8453)');
if (id===8453&&process.env.CONFIRM_MAINNET!=='YES') throw new Error('Mainnet deployment requires CONFIRM_MAINNET=YES after independent audit and operational review');
if (!isAddress(process.env.TREASURY)) throw new Error('Invalid TREASURY');
const owner=process.env.OPERATOR_ADDRESS||privateKeyToAccount(process.env.PRIVATE_KEY).address;
if (!isAddress(owner)) throw new Error('Invalid OPERATOR_ADDRESS');
const feeBps=Number(process.env.NFT_MARKET_FEE_BPS||250);
if (!Number.isInteger(feeBps)||feeBps<0||feeBps>1000) throw new Error('NFT_MARKET_FEE_BPS must be 0-1000');
const chain=id===8453?base:baseSepolia,account=privateKeyToAccount(process.env.PRIVATE_KEY);
const transport=http(process.env.RPC_URL),client=createPublicClient({chain,transport}),wallet=createWalletClient({chain,transport,account});
if (await client.getChainId()!==id) throw new Error('RPC chain mismatch');
const artifact=name=>JSON.parse(fs.readFileSync(`artifacts/${name}.json`,'utf8'));
const deployed={};
async function send(hash,name) {
 const receipt=await client.waitForTransactionReceipt({hash});
 if(receipt.status!=='success') throw new Error(`${name} reverted: ${hash}`);
 return receipt;
}
async function deploy(name,args) {
 const hash=await wallet.deployContract({...artifact(name),args});
 const receipt=await send(hash,name);
 if(!receipt.contractAddress) throw new Error(`${name} has no contract address`);
 deployed[name]={address:receipt.contractAddress,block:receipt.blockNumber.toString(),tx:hash};
 console.log(`${name}: ${receipt.contractAddress} at block ${receipt.blockNumber}`);
 return receipt.contractAddress;
}
const nft=await deploy('CurveballNFT',[process.env.TREASURY,parseEther(process.env.NFT_MINT_FEE_ETH||'0.001'),'Curveball','CURVE']);
const market=await deploy('CurveballMarket',[process.env.TREASURY,feeBps]);
if(owner.toLowerCase()!==account.address.toLowerCase()) {
 for(const [name,address] of [['CurveballNFT',nft],['CurveballMarket',market]]) {
  await send(await wallet.writeContract({address,abi:artifact(name).abi,functionName:'transferOwnership',args:[owner]}),`${name} ownership transfer`);
 }
}
fs.mkdirSync('deployments',{recursive:true});
const record=`deployments/nft-${id}-${Date.now()}.json`;
fs.writeFileSync(record,JSON.stringify({chainId:id,treasury:process.env.TREASURY,owner,contracts:deployed},null,2));
fs.writeFileSync('web/.env.nft-deployments',`NEXT_PUBLIC_CHAIN_ID=${id}\nNEXT_PUBLIC_NFT=${nft}\nNFT_DEPLOY_BLOCK=${deployed.CurveballNFT.block}\nNEXT_PUBLIC_MARKET=${market}\nMARKET_DEPLOY_BLOCK=${deployed.CurveballMarket.block}\n`);
console.log(`Saved ${record} and web/.env.nft-deployments. Copy the values into web/.env.local; do not overwrite existing settings.`);
