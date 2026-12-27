import {test,before,after} from 'node:test';import assert from 'node:assert/strict';
import ganache from 'ganache';import {createPublicClient,createWalletClient,custom,parseEther,zeroAddress} from 'viem';
import {compile} from '../scripts/compile.mjs';
const mocks=`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {Launchpad} from "src/Launchpad.sol";
import {Raffle,IVRFCoordinator} from "src/Raffle.sol";
import {GraduationRouter} from "src/GraduationRouter.sol";
contract MockRouter { uint256 public received; function graduate(address,uint256) external payable {received+=msg.value;} }
contract HarnessPad is Launchpad {constructor(address t,address r) Launchpad(t,r){} function setVolume(address a,uint256 v) external {lifetimeVolume[a]=v;} }
contract MockVRF is IVRFCoordinator {uint256 public next; mapping(uint256=>address) public consumers;function requestRandomWords(RandomWordsRequest calldata) external returns(uint256){uint256 id=++next;consumers[id]=msg.sender;return id;}function fulfill(uint256 id,uint256 word) external {uint256[] memory words=new uint256[](1);words[0]=word;Raffle(consumers[id]).rawFulfillRandomWords(id,words);} }
contract MockPredictionPad {mapping(address=>uint256) public graduatedAt; mapping(address=>uint256) public graduatedBlock; mapping(address=>bool) public isToken;function add(address a) external {isToken[a]=true;}function graduate(address a,uint256 time) external {graduatedAt[a]=time;graduatedBlock[a]=block.number;} }
contract RouterMath is GraduationRouter {constructor() GraduationRouter(address(1),address(2),address(3),address(4)){}function quote(uint256 a,uint256 b) external pure returns(uint160){return _sqrtPriceX96(a,b);} }
contract RejectWinner {function claim(Raffle r) external {r.claim();} receive() external payable {revert("reject");} }
`;
let contracts;before(()=>{contracts=compile({'tests/Mocks.sol':{content:mocks}})});
const providers=[];after(async()=>{for(const p of providers)await p.disconnect();});
function artifact(name){for(const cs of Object.values(contracts))if(cs[name])return {abi:cs[name].abi,bytecode:'0x'+cs[name].evm.bytecode.object};throw Error(name);}
async function setup(){const provider=ganache.provider({logging:{quiet:true},wallet:{totalAccounts:8,defaultBalance:1000},chain:{chainId:31337,hardfork:'shanghai'}});providers.push(provider);const chain={id:31337,name:'Local',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:{default:{http:['http://localhost']}}};const transport=custom(provider),client=createPublicClient({transport,chain}),wallet=createWalletClient({transport,chain});const users=await wallet.getAddresses();
 const deploy=async(name,args=[])=>{const hash=await wallet.deployContract({...artifact(name),args,account:users[0],gas:12000000n});const r=await client.waitForTransactionReceipt({hash});assert.equal(r.status,'success',name);return r.contractAddress;};
 const read=(name,address,functionName,args=[])=>client.readContract({address,abi:artifact(name).abi,functionName,args});
 const write=async(name,address,functionName,args=[],user=users[0],value=0n)=>{const hash=await wallet.writeContract({address,abi:artifact(name).abi,functionName,args,account:user,value,gas:8000000n});const r=await client.waitForTransactionReceipt({hash});if(r.status!=='success')throw Error('reverted: '+functionName);return r;};
 const advance=async(seconds)=>{await provider.request({method:'evm_increaseTime',params:[seconds]});await provider.request({method:'evm_mine',params:[]});};
 return {provider,client,wallet,users,deploy,read,write,advance};}
async function padSetup(harness=false){const c=await setup();const router=await c.deploy('MockRouter');const pad=await c.deploy(harness?'HarnessPad':'Launchpad',[c.users[7],router]);const create=async(ref=zeroAddress,user=c.users[1])=>{await c.write('Launchpad',pad,'create',['Token','TOK','ipfs://test',ref],user);const count=await c.read('Launchpad',pad,'tokenCount');const token=await c.read('Launchpad',pad,'allTokens',[count-1n]);for(let i=0;i<3;i++)await c.advance(1);return token;};return {...c,pad,router,create};}
const E=parseEther;
test('two-tier referrals conserve fee; tiers apply to direct calls; discounts come from platform share',async()=>{
 const c=await padSetup(true);const token=await c.create();await c.create(c.users[3],c.users[2]);
 await c.write('Launchpad',c.pad,'buy',[token,0n,9999999999n,c.users[2]],c.users[4],E('1'));
 assert.equal(await c.read('Launchpad',c.pad,'claimable',[c.users[2]]),E('.003'));assert.equal(await c.read('Launchpad',c.pad,'claimable',[c.users[3]]),E('.0005'));assert.equal(await c.read('Launchpad',c.pad,'claimable',[c.users[7]]),E('.0045'));
 for(const [volume,rate]of [['0',100],['1',90],['10',80],['50',70]]){await c.write('HarnessPad',c.pad,'setVolume',[c.users[5],E(volume)]);assert.equal(await c.read('Launchpad',c.pad,'feeBpsFor',[c.users[5]]),rate);}
 const before=await c.read('Launchpad',c.pad,'claimable',[c.users[7]]);await c.write('Launchpad',c.pad,'buy',[token,0n,9999999999n,c.users[2]],c.users[5],E('1'));assert.equal((await c.read('Launchpad',c.pad,'claimable',[c.users[7]]))-before,E('.0015'));
});
test('graduation refunds excess, records real lifetime volume and timestamp; no second-tier self payout',async()=>{
 const c=await padSetup();const token=await c.create();await c.create(c.users[4],c.users[2]);
 await c.write('Launchpad',c.pad,'buy',[token,0n,9999999999n,c.users[2]],c.users[4],E('50'));
 assert.equal(await c.read('Launchpad',c.pad,'claimable',[c.users[4]]),0n);const volume=await c.read('Launchpad',c.pad,'lifetimeVolume',[c.users[4]]);assert(volume<E('4'));assert(volume>E('3'));assert((await c.read('Launchpad',c.pad,'graduatedAt',[token]))>0n);
 await assert.rejects(c.write('Launchpad',c.pad,'buy',[token,0n,9999999999n,zeroAddress],c.users[4],E('.1')));
});
test('vault isolates principal, allocates old fees before new deposits, and permits complete withdrawal',async()=>{
 const c=await padSetup();const vault=await c.deploy('FeeVault',[c.pad,c.users[7]]);await c.write('Launchpad',c.pad,'configureVault',[vault,10000]);const token=await c.create();
 await assert.rejects(c.write('Launchpad',c.pad,'configureVault',[vault,5000]));
 await c.write('FeeVault',vault,'deposit',[],c.users[2],E('1'));
 await c.write('Launchpad',c.pad,'buy',[token,0n,9999999999n,zeroAddress],c.users[4],E('.5'));
 const old=await c.read('FeeVault',vault,'pending',[c.users[2]]);assert(old>0n);
 await c.write('FeeVault',vault,'deposit',[],c.users[3],E('1'));assert.equal(await c.read('FeeVault',vault,'pending',[c.users[3]]),0n);
 await c.write('Launchpad',c.pad,'buy',[token,0n,9999999999n,zeroAddress],c.users[4],E('.5'));
 assert.equal(await c.read('FeeVault',vault,'pending',[c.users[2]]),old+(await c.read('FeeVault',vault,'pending',[c.users[3]])));
 await c.write('FeeVault',vault,'withdraw',[E('1')],c.users[2]);await c.write('FeeVault',vault,'withdraw',[E('1')],c.users[3]);assert.equal(await c.read('FeeVault',vault,'totalDeposited'),0n);
 await c.write('FeeVault',vault,'claim',[],c.users[2]);await c.write('FeeVault',vault,'claim',[],c.users[3]);assert.equal(await c.read('FeeVault',vault,'pending',[c.users[2]]),0n);
});
test('raffle caps and seals entries, authenticates VRF, selects weighted winner and blocks replay',async()=>{
 const c=await setup();const vrf=await c.deploy('MockVRF');const raffle=await c.deploy('Raffle',[c.users[0],vrf,1n,'0x'+'11'.repeat(32),300000,3,true]);const now=Number((await c.client.getBlock()).timestamp);const start=now+10;await c.write('Raffle',raffle,'openRound',[start,start+604800],c.users[0],E('.5'));
 const users=[c.users[1],c.users[2]].sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase()));
 await assert.rejects(c.write('Raffle',raffle,'appendEntries',[1n,users,[1,50]]));await c.advance(604820);
 await assert.rejects(c.write('Raffle',raffle,'appendEntries',[1n,[users[0]],[51]]));await c.write('Raffle',raffle,'appendEntries',[1n,users,[1,50]]);
 await assert.rejects(c.write('Raffle',raffle,'appendEntries',[1n,[users[0]],[1]]));await c.write('Raffle',raffle,'requestDraw',[1n]);await assert.rejects(c.write('Raffle',raffle,'requestDraw',[1n]));await assert.rejects(c.write('Raffle',raffle,'rawFulfillRandomWords',[1n,[1n]],c.users[2]));
 await c.write('MockVRF',vrf,'fulfill',[1n,1n]);assert.equal((await c.read('Raffle',raffle,'rounds',[1n]))[5].toLowerCase(),users[1].toLowerCase());await c.write('MockVRF',vrf,'fulfill',[1n,0n]);assert.equal(await c.read('Raffle',raffle,'claimable',[users[1]]),E('.5'));
 await c.write('Raffle',raffle,'claim',[],users[1]);await assert.rejects(c.write('Raffle',raffle,'claim',[],users[1]));
});
test('staked predictions settle permissionlessly and winners receive stake plus losing pool minus fee',async()=>{
 const c=await setup();const pad=await c.deploy('MockPredictionPad');const a=c.users[6],b=c.users[7];await c.write('MockPredictionPad',pad,'add',[a]);await c.write('MockPredictionPad',pad,'add',[b]);const pred=await c.deploy('Predictions',[c.users[0],pad,c.users[5],250]);const now=Number((await c.client.getBlock()).timestamp);
 await c.write('Predictions',pred,'openMatch',[a,b,now+100,now+500,true]);await c.write('Predictions',pred,'predict',[1n,1],c.users[1],E('1'));await c.write('Predictions',pred,'predict',[1n,2],c.users[2],E('2'));await assert.rejects(c.write('Predictions',pred,'predict',[1n,2],c.users[1],E('1')));
 await c.advance(110);await c.write('MockPredictionPad',pad,'graduate',[a,BigInt(now+105)]);await c.advance(1);await c.write('Predictions',pred,'settle',[1n],c.users[4]);const m=await c.read('Predictions',pred,'matches',[1n]);assert.equal(m[5],1);assert.equal(m[9],E('2.95'));assert.equal(await c.read('Predictions',pred,'claimable',[c.users[5]]),E('.05'));await c.write('Predictions',pred,'claimMatch',[1n],c.users[1]);await assert.rejects(c.write('Predictions',pred,'claimMatch',[1n],c.users[1]));
});
test('expired staked matches refund; free picks reject value and split sponsor prize',async()=>{
 const c=await setup();const pad=await c.deploy('MockPredictionPad');const a=c.users[6],b=c.users[7];await c.write('MockPredictionPad',pad,'add',[a]);await c.write('MockPredictionPad',pad,'add',[b]);const pred=await c.deploy('Predictions',[c.users[0],pad,c.users[5],250]);let now=Number((await c.client.getBlock()).timestamp);
 await c.write('Predictions',pred,'openMatch',[a,b,now+50,now+100,true]);await c.write('Predictions',pred,'predict',[1n,1],c.users[1],E('1'));await c.advance(110);await c.write('Predictions',pred,'settle',[1n]);assert.equal((await c.read('Predictions',pred,'matches',[1n]))[5],3);await c.write('Predictions',pred,'claimMatch',[1n],c.users[1]);
 now=Number((await c.client.getBlock()).timestamp);await c.write('Predictions',pred,'openMatch',[a,b,now+50,now+100,false],c.users[0],E('.3'));await assert.rejects(c.write('Predictions',pred,'predict',[2n,1],c.users[1],E('.1')));await c.write('Predictions',pred,'predict',[2n,1],c.users[1]);await c.write('Predictions',pred,'predict',[2n,1],c.users[2]);await c.advance(60);await c.write('MockPredictionPad',pad,'graduate',[a,BigInt(now+55)]);await c.advance(1);await c.write('Predictions',pred,'settle',[2n]);await c.write('Predictions',pred,'claimMatch',[2n],c.users[1]);await c.write('Predictions',pred,'claimMatch',[2n],c.users[2]);assert.equal((await c.read('Predictions',pred,'matches',[2n]))[11],E('.3'));
});
test('NFT mint, approval, escrow, reprice, cancel and sale transfer real ownership and clear listing lookup',async()=>{
 const c=await setup();const nft=await c.deploy('CurveballNFT',[c.users[7],E('.001'),'Curveball','CB']);const market=await c.deploy('CurveballMarket',[c.users[7],250]);
 await c.write('CurveballNFT',nft,'createNft',['ipfs://metadata'],c.users[1],E('.001'));assert.equal((await c.read('CurveballNFT',nft,'ownerOf',[1n])).toLowerCase(),c.users[1].toLowerCase());
 await c.write('CurveballNFT',nft,'approve',[market,1n],c.users[1]);await c.write('CurveballMarket',market,'list',[nft,1n,E('.1')],c.users[1]);assert.equal(await c.read('CurveballMarket',market,'activeListing',[nft,1n]),1n);await c.write('CurveballMarket',market,'changePrice',[1n,E('.2')],c.users[1]);await c.write('CurveballMarket',market,'cancel',[1n],c.users[1]);assert.equal(await c.read('CurveballMarket',market,'activeListing',[nft,1n]),0n);
 await c.write('CurveballNFT',nft,'approve',[market,1n],c.users[1]);await c.write('CurveballMarket',market,'list',[nft,1n,E('.1')],c.users[1]);await assert.rejects(c.write('CurveballMarket',market,'buy',[2n],c.users[2],E('.09')));await c.write('CurveballMarket',market,'buy',[2n],c.users[2],E('.1'));assert.equal((await c.read('CurveballNFT',nft,'ownerOf',[1n])).toLowerCase(),c.users[2].toLowerCase());assert.equal(await c.read('CurveballMarket',market,'activeListing',[nft,1n]),0n);
});
test('graduation price arithmetic handles either token ordering without uint256 shift overflow',async()=>{const c=await setup();const router=await c.deploy('RouterMath');for(const [a,b]of [[E('200000000'),E('3')],[E('3'),E('200000000')]]){const root=await c.read('RouterMath',router,'quote',[a,b]);assert(root>0n);assert(root*root<=(b*(1n<<192n))/a);assert((root+1n)*(root+1n)>(b*(1n<<192n))/a);}});
test('sell requires approval, enforces minimum output, and applies tier discount after crossing 1 ETH',async()=>{
 const c=await padSetup();const token=await c.create();await c.write('Launchpad',c.pad,'buy',[token,0n,9999999999n,zeroAddress],c.users[2],E('1'));
 const balance=await c.read('CurveToken',token,'balanceOf',[c.users[2]]);await assert.rejects(c.write('Launchpad',c.pad,'sell',[token,balance,0n,9999999999n],c.users[2]));await c.write('CurveToken',token,'approve',[c.pad,balance],c.users[2]);await assert.rejects(c.write('Launchpad',c.pad,'sell',[token,balance,E('2'),9999999999n],c.users[2]));const creatorBefore=await c.read('Launchpad',c.pad,'claimable',[c.users[1]]);await c.write('Launchpad',c.pad,'sell',[token,balance,0n,9999999999n],c.users[2]);assert.equal(await c.read('CurveToken',token,'balanceOf',[c.users[2]]),0n);assert((await c.read('Launchpad',c.pad,'claimable',[c.users[1]]))>creatorBefore);assert((await c.read('Launchpad',c.pad,'lifetimeVolume',[c.users[2]]))>E('1.9'));
});
test('prediction ties void stakes; an already graduated token cannot accept a new pick',async()=>{
 const c=await setup();const pad=await c.deploy('MockPredictionPad');const a=c.users[6],b=c.users[7];await c.write('MockPredictionPad',pad,'add',[a]);await c.write('MockPredictionPad',pad,'add',[b]);const pred=await c.deploy('Predictions',[c.users[0],pad,c.users[5],250]);const now=Number((await c.client.getBlock()).timestamp);await c.write('Predictions',pred,'openMatch',[a,b,now+50,now+100,true]);await c.write('Predictions',pred,'predict',[1n,1],c.users[1],E('.1'));await c.write('MockPredictionPad',pad,'graduate',[a,BigInt(now+10)]);await assert.rejects(c.write('Predictions',pred,'predict',[1n,2],c.users[2],E('.1')));await c.write('MockPredictionPad',pad,'graduate',[b,BigInt(now+10)]);await c.advance(60);await c.write('Predictions',pred,'settle',[1n]);assert.equal((await c.read('Predictions',pred,'matches',[1n]))[5],3);await c.write('Predictions',pred,'claimMatch',[1n],c.users[1]);assert.equal(await c.read('Predictions',pred,'claimable',[c.users[5]]),0n);
});
