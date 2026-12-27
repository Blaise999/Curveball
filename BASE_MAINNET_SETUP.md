# Curveball: deploy on Base Mainnet and start the app

This package targets Base Mainnet, chain ID **8453**, using real ETH, like the supplied Aurora project. "Push the contract" means deploy compiled Solidity through a blockchain transaction. Pushing code to GitHub or Vercel publishes your files/site; it does not deploy Solidity. You do not need Remix for this package: the included npm scripts compile and deploy the contracts.

## 1. Open the right folder

Extract the ZIP. Open the **launchpad** folder in VS Code, then Terminal → New Terminal. You should see `package.json`, `src`, `scripts`, and `web`. All commands below are PowerShell-compatible. Install Node.js 22 LTS first if `node --version` and `npm --version` do not work.

There are two npm projects: **launchpad** installs contract tools; **launchpad/web** installs the website. Run installation in both, as shown below. Preserve your existing environment files when replacing an older copy.

## 2. Get your accounts and ETH ready

| Item | Where/how to obtain it | What to save |
|---|---|---|
| Base RPC | Create a Base Mainnet application with an RPC provider such as Alchemy; use an endpoint with historical log access | HTTPS RPC URL; browser keys are public |
| Deployment wallet | Dedicated EOA wallet you control, funded with **ETH on Base** | Address and private key, kept locally |
| Treasury | Wallet you control for receiving fees | Public address |
| Operator | Wallet used to open rounds/matches and edit NFT/market settings | Public address; blank uses deployer |
| PostgreSQL | Managed PostgreSQL such as Supabase/Neon, or included Docker Compose | Server connection string, including provider-required TLS settings |
| Pinata | Create account and API key with IPFS file and JSON pinning permissions | JWT; save it server-side |
| Chainlink VRF | Open https://vrf.chain.link, connect wallet, select Base Mainnet, create subscription | Subscription ID; fund native ETH for the default native-payment setting |
| Domain/hosting | Your domain and a Next.js-compatible host | Exact site origin, e.g. `https://your-domain.com` |

Do not send a seed phrase or private key to anyone. The app's hosted server needs no deployment key. A hardware wallet without an exportable key needs a separate signing/deployment workflow; the included CLI uses a local EOA private key.

The deployer pays gas for several deployments and configuration transactions. Gas costs vary; no fixed ETH amount is guaranteed. VRF subscription funding and raffle/prediction prize funds are separate from deployment gas. Stop using the deployment wallet for other transactions while the script runs: the router links to a predicted Launchpad address using consecutive wallet nonces.

## 3. Configure the contract environment

From **launchpad**, create a root `.env` by copying `.env.example` (only if `.env` does not already exist):

```powershell
Copy-Item .env.example .env
```

Open `.env` and fill your values:

```dotenv
CHAIN_ID=8453
RPC_URL=https://YOUR_BASE_MAINNET_RPC
PRIVATE_KEY=0xYOUR_DEPLOYMENT_PRIVATE_KEY
TREASURY=0xYOUR_TREASURY_ADDRESS
OPERATOR_ADDRESS=0xYOUR_OPERATOR_ADDRESS
VRF_SUBSCRIPTION_ID=YOUR_DECIMAL_SUBSCRIPTION_ID
CONFIRM_MAINNET=YES
```

`CONFIRM_MAINNET=YES` is your explicit local switch allowing the script to broadcast real transactions. It is blank in the template. Contracts remain unaudited; the included tests do not certify mainnet safety.

The template already includes these Base Mainnet infrastructure values, checked against the official docs on 30 September 2026:

```dotenv
UNISWAP_V3_FACTORY=0x33128a8fC17869897dcE68Ed026d694621f6FDfD
UNISWAP_V3_POSITION_MANAGER=0x03a520b32C04BF3bEEf7BEb72E919cf822Ed34f1
WETH=0x4200000000000000000000000000000000000006
VRF_COORDINATOR=0xd5D517aBE5cF79B7e95eC98dB0f0277788aFF634
VRF_KEY_HASH=0xdc2f87677b01473c763cb0aee938ed3341512f6057324a584e5944e786144d70
VRF_NATIVE_PAYMENT=true
VRF_CALLBACK_GAS_LIMIT=300000
VRF_CONFIRMATIONS=3
```

Sources: [Uniswap Base deployments](https://developers.uniswap.org/docs/protocols/v3/deployments/v3-base-deployments), [Chainlink VRF networks](https://docs.chain.link/vrf/v2-5/supported-networks). Do not use Ethereum or Sepolia addresses for these Base Mainnet settings.

Choose your fees in the same `.env`:

```dotenv
NFT_MINT_FEE_ETH=0.001
NFT_MARKET_FEE_BPS=250
VAULT_SHARE_BPS=5000
PREDICTION_FEE_BPS=250
```

`0.001` is the flat NFT mint fee in ETH. `250` is 2.5%. `VAULT_SHARE_BPS=5000` routes half the net platform trading share to the vault; it is not a guaranteed yield. A mint fee is not an NFT's guaranteed resale value. These example values can be changed before deploying.

## 4. Install and compile

Still in **launchpad**:

```powershell
npm ci
npm run compile
npm test
```

Compilation creates `artifacts` and regenerates the frontend ABIs. Tests run against a local EVM and spend no real ETH. A Ganache native-binary warning may report a JavaScript fallback; check the final test result.

## 5. Deploy all contracts

From **launchpad**, after filling `.env`:

```powershell
npm run deploy
```

This broadcasts transactions signed with the local deployment key. Wait for completion. It deploys **GraduationRouter, Launchpad, LaunchpadLens, FeeVault, CurveballNFT, CurveballMarket, Raffle, and Predictions**, and configures vault routing. NFT/market ownership transfers to `OPERATOR_ADDRESS` if specified; raffle/prediction ownership is assigned to that address at deployment. The vault-routing configuration is performed by the deployer; operator ownership does not add arbitrary Launchpad admin powers.

On success you get:

- `deployments/8453-TIMESTAMP.json`: addresses, transaction hashes, and receipt block numbers. Back this up.
- `web/.env.deployments`: ready-to-copy `NEXT_PUBLIC_*` address values and `*_DEPLOY_BLOCK` values.

Open each transaction hash or address at https://basescan.org to inspect the real deployment. Deployment does not automatically verify Solidity source on Basescan. Source verification is a separate operation; preserve the compiler version/settings and constructor arguments if using the explorer verifier.

If the script fails after sending transactions, inspect the printed transaction hashes/addresses before running it again. The script is not resumable; a second run creates new contracts and spends gas again. Do not overwrite a working suite just to restart the site. Existing Aurora contract addresses cannot replace Curveball's contracts.

For an NFT-only initial launch, `npm run deploy:nft` deploys CurveballNFT and CurveballMarket without requiring Uniswap/VRF configuration. It writes `web/.env.nft-deployments`. Use the full `npm run deploy` path above when you want the complete suite; don't run both as part of one deployment.

## 6. Finish the raffle's VRF setup

Return to your Base Mainnet subscription in https://vrf.chain.link. Add the **deployed Raffle address** as a consumer. Fund its native ETH balance because `VRF_NATIVE_PAYMENT=true`. Keep it funded and monitor pending draws. Sending a raffle prize to the contract does not fund its VRF subscription.

## 7. Configure the website

From **launchpad**:

```powershell
cd web
npm ci
Copy-Item .env.example .env.local
```

Skip the copy command if you already have `.env.local`. Open `.env.local`, retain Base Mainnet values, and fill:

```dotenv
NEXT_PUBLIC_CHAIN_ID=8453
NEXT_PUBLIC_RPC=https://YOUR_BROWSER_BASE_RPC
RPC_URL=https://YOUR_SERVER_BASE_RPC
DATABASE_URL=YOUR_POSTGRES_CONNECTION_STRING
APP_ORIGIN=http://localhost:3000
PINATA_JWT=YOUR_PINATA_JWT
CRON_SECRET=YOUR_RANDOM_SECRET
NEXT_PUBLIC_IPFS_GATEWAY=https://ipfs.io/ipfs
```

Generate the cron secret locally:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Now open `web/.env.deployments` and copy its address/block lines into `.env.local`, replacing the placeholder lines. Do not replace the entire `.env.local`: you need to retain database, RPC, Pinata and origin values. `*_DEPLOY_BLOCK` values are actual receipt blocks, not contract addresses. The app requires no SMTP, social JWT secret, or wallet key for profiles/messages. Never add `PRIVATE_KEY` to the web file or hosting environment.

## 8. Initialize PostgreSQL and the event index

If using managed PostgreSQL, ensure its connection string is correct. For local Docker Postgres, open a second terminal in **launchpad** and run:

```powershell
docker compose up -d postgres
```

The local template's database URL matches that Docker configuration. Back in the **web** terminal:

```powershell
npm run db:migrate
npm run index
```

Repeat `npm run index` until the output says `caughtUp: true`. Each run processes a bounded block range. With `INDEXER_CONFIRMATIONS=64`, newly minted/traded items appear after that confirmation offset and indexing, not instantly. Lower `INDEXER_BLOCK_RANGE` if your RPC rejects large log requests.

## 9. Run locally and exercise the features

From **web**:

```powershell
npm run dev
```

Open http://localhost:3000. Connect a Base Mainnet wallet, sign the gas-free sign-in message, save its name/handle, and open its public view. Mint from `/mint`, then index after confirmations. Try a real NFT listing/buy with wallets you control. Token creation/trading and vault actions also spend real ETH; check amounts and wallet transaction details.

`/api/health` reports configured contract code, database/index state, and whether a Pinata key exists. It does not prove the Pinata key works or the VRF subscription is funded. Public profiles, token/reward sections and NFT galleries derive from the configured chain's indexed events. Explore searches saved wallet-backed members. Operator-created launch profiles can be created through normal wallet sign-in or the signed importer in SOCIAL_SETUP.md; profile imports do not mint NFTs.

## 10. Publish the website

Use **web** as your hosting project's root directory. Build command: `npm run build`; a persistent Node host uses `npm start` to serve it. Set the same web variables in hosting before building. Set `APP_ORIGIN` to the exact HTTPS domain, without a trailing slash. A domain change creates a separate social namespace; plan migration for any existing profiles/messages rather than assuming local profiles move automatically.

`NEXT_PUBLIC_*` values are compiled into the browser bundle: rebuild after changes. Keep deployment keys and root `.env` off the host/repository. Git ignores the local env files. Scheduled indexing calls `GET https://your-domain.com/api/cron/index` every five minutes with `Authorization: Bearer YOUR_CRON_SECRET`, or runs `npm run index` in a persistent worker. Check your host's cron frequency/runtime support.

## 11. Start the operator-managed features

Contracts being deployed does not automatically create campaigns or matches:

- **Raffle:** owner opens/funds a round at `/admin`; users enter; after the deadline and index catch-up, use the raffle publisher to freeze/publish entries, then request VRF draw. Winner claims. The publisher key belongs only in the local CLI environment, not hosting.
- **Predictions:** owner creates a match with two valid live tokens and deadlines. Fund a sponsor prize for free matches; staked matches are funded by participant stakes. Settle after a valid outcome; recipients claim.
- **Vault:** deposits and reward claims are wallet transactions. Rewards come from actual routed trading fees. NFT fees do not automatically feed the vault.
- **Referrals/creator earnings:** trade fees accrue on-chain and recipients claim at `/earnings`. Tiers, badges and activity update from indexed events.

SETUP.md contains the detailed round-publishing, prediction settlement, reward accounting, limits, and deployment-review instructions. SOCIAL_SETUP.md covers profiles and privacy. Contract and live-service review remains necessary before accepting public funds.

## Common problems

| Error/symptom | What to do |
|---|---|
| `npm` not recognized | Install Node.js, close/reopen VS Code terminal |
| Missing `package.json` | Open `launchpad` for contract commands; `launchpad/web` for app commands |
| Missing Fontsource CSS | Run `npm ci` inside `web` |
| Mainnet confirmation required | Set root `CONFIRM_MAINNET=YES` when intentionally deploying |
| RPC chain mismatch | Choose Base Mainnet endpoint and chain ID 8453 in both environments |
| Missing artifacts | Run root `npm run compile` before deployment |
| Insufficient funds | Fund deployment wallet with ETH on Base; Ethereum-network balance is separate |
| NFT/profile stats missing | Check database/migration, copied receipt blocks, confirmations and indexer |
| Upload rejected | Match `APP_ORIGIN`; check Pinata permissions and quota |
| Raffle draw fails | Check consumer address, subscription ID, native ETH funds and entries |
| Admin controls fail | Connect the contract's actual owner wallet |
