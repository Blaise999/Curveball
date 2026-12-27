import 'dotenv/config';import fs from 'node:fs';
import {createPublicClient,createWalletClient,http,getContractAddress,isAddress,parseEther} from 'viem';import {base,baseSepolia} from 'viem/chains';import {privateKeyToAccount} from 'viem/accounts';
const required=['PRIVATE_KEY','RPC_URL','TREASURY','UNISWAP_V3_FACTORY','UNISWAP_V3_POSITION_MANAGER','WETH','VRF_COORDINATOR','VRF_SUBSCRIPTION_ID','VRF_KEY_HASH'];for(const n of required)if(!process.env[n])throw new Error(`${n} is required`);
const id=Number(process.env.CHAIN_ID||84532);if(![8453,84532].includes(id))throw new Error('Use Base Sepolia or Base');
if(id===8453&&process.env.CONFIRM_MAINNET!=='YES')throw new Error('Mainnet deployment requires CONFIRM_MAINNET=YES after independent audit and operational review');
const chain=id===8453?base:baseSepolia,account=privateKeyToAccount(process.env.PRIVATE_KEY),transport=http(process.env.RPC_URL),client=createPublicClient({chain,transport}),wallet=createWalletClient({chain,transport,account});
if(await client.getChainId()!==id)throw new Error('RPC chain mismatch');
const treasury=process.env.TREASURY,owner=process.env.OPERATOR_ADDRESS||account.address;
if(!isAddress(treasury)||!isAddress(owner))throw new Error('Invalid treasury or owner');
for(const n of ['UNISWAP_V3_FACTORY','UNISWAP_V3_POSITION_MANAGER','WETH','VRF_COORDINATOR'])if(!isAddress(process.env[n])||!await client.getCode({address:process.env[n]}))throw new Error(`${n} has no contract code on selected chain`);
const artifacts=name=>JSON.parse(fs.readFileSync(`artifacts/${name}.json`,'utf8'));const deployed={};
async function deploy(name,args){const artifact=artifacts(name);const hash=await wallet.deployContract({...artifact,args});const receipt=await client.waitForTransactionReceipt({hash});if(receipt.status!=='success'||!receipt.contractAddress)throw new Error(`${name} deploy failed`);deployed[name]={address:receipt.contractAddress,block:receipt.blockNumber.toString(),tx:hash};console.log(name,receipt.contractAddress);return receipt.contractAddress;}
async function write(name,address,fn,args){const hash=await wallet.writeContract({address,abi:artifacts(name).abi,functionName:fn,args});const r=await client.waitForTransactionReceipt({hash});if(r.status!=='success')throw new Error(`${fn} failed`);}
const nonce=await client.getTransactionCount({address:account.address,blockTag:'pending'});const predicted=getContractAddress({from:account.address,nonce:BigInt(nonce+1)});
const router=await deploy('GraduationRouter',[predicted,process.env.UNISWAP_V3_FACTORY,process.env.UNISWAP_V3_POSITION_MANAGER,process.env.WETH]);
const pad=await deploy('Launchpad',[treasury,router]);if(pad.toLowerCase()!==predicted.toLowerCase())throw new Error('Nonce changed; stop and inspect deployment');
await deploy('LaunchpadLens',[pad]);const vault=await deploy('FeeVault',[pad,treasury]);await write('Launchpad',pad,'configureVault',[vault,Number(process.env.VAULT_SHARE_BPS||5000)]);
const nft=await deploy('CurveballNFT',[treasury,parseEther(process.env.NFT_MINT_FEE_ETH||'0.001'),'Curveball','CURVE']);
const market=await deploy('CurveballMarket',[treasury,Number(process.env.NFT_MARKET_FEE_BPS||250)]);
await deploy('Raffle',[owner,process.env.VRF_COORDINATOR,BigInt(process.env.VRF_SUBSCRIPTION_ID),process.env.VRF_KEY_HASH,Number(process.env.VRF_CALLBACK_GAS_LIMIT||300000),Number(process.env.VRF_CONFIRMATIONS||3),process.env.VRF_NATIVE_PAYMENT!=='false']);
await deploy('Predictions',[owner,pad,treasury,Number(process.env.PREDICTION_FEE_BPS||250)]);
if(owner.toLowerCase()!==account.address.toLowerCase()){await write('CurveballNFT',nft,'transferOwnership',[owner]);await write('CurveballMarket',market,'transferOwnership',[owner]);}
fs.mkdirSync('deployments',{recursive:true});fs.writeFileSync(`deployments/${id}-${Date.now()}.json`,JSON.stringify({chainId:id,treasury,owner,contracts:deployed},null,2));
const names={Launchpad:'LAUNCHPAD',LaunchpadLens:'LENS',FeeVault:'VAULT',CurveballNFT:'NFT',CurveballMarket:'MARKET',Raffle:'RAFFLE',Predictions:'PREDICTIONS'};
const lines=[`NEXT_PUBLIC_CHAIN_ID=${id}`];for(const [contract,n]of Object.entries(names)){lines.push(`NEXT_PUBLIC_${n}=${deployed[contract].address}`,`${n}_DEPLOY_BLOCK=${deployed[contract].block}`);}
fs.writeFileSync('web/.env.deployments',lines.join('\n')+'\n');console.log('Deployment complete. Copy web/.env.deployments values into web/.env.local. Add the Raffle as a VRF subscription consumer and fund the subscription.');
