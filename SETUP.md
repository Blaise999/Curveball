# Curveball — full installation and operating guide

For your **Base Mainnet (8453)** deployment, start with **BASE_MAINNET_SETUP.md**. It is the ordered walkthrough and matches this package's mainnet environment templates. The Sepolia examples below are optional test-network examples: use 8453, your Base Mainnet RPC, and the provided Base Mainnet infrastructure values for the live deployment. Do not mix network values.

This package includes the contracts, web application, SQL schema, scheduled event indexer, raffle publisher, deployment script and tests. It does **not** contain deployed addresses, funded wallets, API credentials or a running database. Environment values connect the software to those services; they do not create them.

## 1. What is included

| Feature | Implementation / page | Runs automatically? |
|---|---|---|
| Token launch and trading | Launchpad + Lens + GraduationRouter; `/`, `/create`, `/token/ADDRESS` | Wallet transactions; graduation happens inside the threshold buy. |
| Reputation + fee tiers | Lifetime gross buy/sell ETH tracked in Launchpad; `/reputation` | Discounts apply on-chain, including direct contract calls. Indexed badges lag until cron catches up. |
| Streaks, badges, leaderboard, activity | PostgreSQL event index; `/community` and `/reputation` | Cron every 5 minutes. |
| Two-tier referrals | Sticky first referrer; `/earnings` | Fees accrue on trades, then recipients claim. |
| NFT mint and marketplace | CurveballNFT + CurveballMarket; `/mint`, `/gallery`, `/nft/ID` | IPFS pinning, wallet mint, approve/list/buy/cancel/update price. |
| Weekly raffle | Raffle with Chainlink VRF v2.5; `/raffle` | Operator funds round, publishes entries, requests randomness; winner claims. |
| ETH fee-share vault | FeeVault; `/vault` | Fees accrue on trades. Deposit/withdraw/claim synchronizes rewards. |
| Free and staked predictions | Predictions; `/predictions` | Operator creates match; anybody can settle; winners/refund recipients claim. |
| Contract administration | `/admin` | Connect the relevant owner wallet; settings are actual contract transactions. |

## 2. Prerequisites

- Node.js 22 or 24 and npm.
- A wallet with Base Sepolia ETH for contract deployment and test transactions.
- A Base Sepolia RPC endpoint supporting historical logs. A dedicated endpoint is preferable to the public test endpoint for indexing.
- PostgreSQL. The included Docker Compose file starts a local PostgreSQL 16 instance, bound only to localhost. Managed PostgreSQL also works.
- A Pinata JWT for image and JSON pinning. No NFT images or metadata can be uploaded until this is configured.
- A Chainlink VRF v2.5 subscription on the **same network** as the contracts, with native ETH or LINK funding matching `VRF_NATIVE_PAYMENT`.
- The Uniswap v3 factory, nonfungible position manager, and WETH contract addresses for that network.

References for network values and service setup:

- Chainlink networks and coordinator/key-hash values: https://docs.chain.link/vrf/v2-5/supported-networks
- Create/fund subscription and add consumer: https://docs.chain.link/vrf/v2-5/subscription/create-manage
- VRF request/fulfillment: https://docs.chain.link/vrf/v2-5/subscription/get-a-random-number
- VRF security, including no rerolls: https://docs.chain.link/vrf/v2-5/security
- Uniswap Base and Base Sepolia deployment addresses: https://developers.uniswap.org/docs/protocols/v3/deployments/v3-base-deployments
- Pinata: https://docs.pinata.cloud/

Use the exact selected network's values. Addresses are intentionally not copied from another chain. Deployment checks that external contract addresses contain code; this does not certify that they are the intended implementations.

## 3. Install dependencies and compile

From the `launchpad` directory:

```bash
npm ci
npm run compile
npm test
cd web
npm ci
npm run typecheck
npm test
```

`npm run compile` in the root uses Solidity 0.8.24, builds `artifacts/`, and regenerates `web/lib/generated/` ABIs from the actual contracts. Run it whenever you change Solidity. The npm tests execute contracts on a local Ganache EVM and do not need wallet keys, an RPC account or Foundry.

The original Foundry scripts remain as legacy standalone deployments. Use the **root npm deployment script** for this expanded suite. The updated code uses IR compilation; Foundry config has been aligned. The npm tests are the tested path.

### NFT-first deployment (without Uniswap or VRF)

If you want profiles, minting and the gallery live before the trading/raffle contracts, deploy only the two NFT contracts. From the project root, put `CHAIN_ID`, `RPC_URL`, `PRIVATE_KEY`, `TREASURY`, optional `OPERATOR_ADDRESS`, `NFT_MINT_FEE_ETH` and `NFT_MARKET_FEE_BPS` in root `.env`, then run:

```bash
npm ci
npm run compile
npm run deploy:nft
```

This produces `web/.env.nft-deployments` with actual `NEXT_PUBLIC_NFT`, `NEXT_PUBLIC_MARKET` and receipt block numbers. Copy those lines into `web/.env.local`. Leave unconfigured non-NFT contract addresses at zero and their deployment blocks blank; the indexer skips them. Do not run `deploy:nft` again to “restart” an existing NFT contract: that creates a new collection and does not migrate ownership. The mint contract is `src/CurveballNFT.sol`: any caller pays exactly `mintFee`, `createNft(tokenURI)` mints ERC-721 token to that caller, remembers the original creator, and forwards fee to `TREASURY`. The separate `CurveballMarket` handles escrow, listings, sales and its resale fee.

You still need `DATABASE_URL`, chain-matching `NEXT_PUBLIC_RPC` and `RPC_URL`, exact `APP_ORIGIN`, and `PINATA_JWT` in the web env. Run the migration and event index as below. Minting is a wallet transaction; neither a database row nor a profile import creates an NFT. The generated ABI matches the compiled contract.

## 4. Set the contract environment

At the project root, copy `.env.example` to `.env` and fill it in. This file is separate from the web environment.

| Variable | What to put in it |
|---|---|
| `CHAIN_ID` | `84532` for Base Sepolia. |
| `RPC_URL` | Your private Base Sepolia RPC URL. |
| `PRIVATE_KEY` | Deployment wallet's `0x` private key. Keep it local; do not put it on your web host. |
| `TREASURY` | Wallet receiving platform fees, NFT mint fees and marketplace fees. |
| `OPERATOR_ADDRESS` | Wallet that will own the NFT, market, raffle and prediction contracts. Blank uses deployer. The raffle CLI publisher currently signs with an EOA owner. |
| `UNISWAP_V3_FACTORY` | Official v3 factory on the selected chain. |
| `UNISWAP_V3_POSITION_MANAGER` | Official nonfungible position manager on that chain. |
| `WETH` | That network's wrapped ETH contract. |
| `VRF_COORDINATOR` | Chainlink v2.5 coordinator on that chain. |
| `VRF_SUBSCRIPTION_ID` | Subscription ID you created; a decimal integer. |
| `VRF_KEY_HASH` | Gas-lane key hash from Chainlink's network page. |
| `VRF_NATIVE_PAYMENT` | `true` to charge subscription ETH; `false` to charge LINK. |
| `VRF_CALLBACK_GAS_LIMIT` | `300000` default; tested callback uses bounded binary search. |
| `VRF_CONFIRMATIONS` | `3` default; must be within the coordinator's supported range. |
| `NFT_MINT_FEE_ETH` | For example `0.001`. |
| `NFT_MARKET_FEE_BPS` | `250` = 2.5% resale fee. |
| `VAULT_SHARE_BPS` | `5000` = half of the remaining platform trading share goes to vault depositors. |
| `PREDICTION_FEE_BPS` | `250` = 2.5% of the losing stake pool. |

Then, from the root:

```bash
npm run deploy
```

The script deploys router → Launchpad → Lens → vault → NFT → market → raffle → predictions and configures the vault route. It writes a deployment receipt manifest in `deployments/` and public address/block values to `web/.env.deployments`. Keep the manifest. If a deployment fails midway, inspect its confirmed transactions before rerunning; the script is not a resumable deployment orchestrator.

**New suite, new state:** these contracts are not upgradeable. Changing an old address in env does not upgrade it or migrate old token balances. Existing NFT/token owners keep their old contracts. This deployment's reputation, referrals and balances start from this deployment's events. Use one consistent set of new addresses and communicate a migration separately if you already have real users.

## 5. Finish VRF setup

In Chainlink's subscription manager on the same chain:

1. Open the subscription used during deployment.
2. Add the deployed **Raffle address** as a consumer.
3. Fund its ETH or LINK balance according to `VRF_NATIVE_PAYMENT`.
4. Keep the subscription funded and monitor requests.

Funding a raffle prize does not fund VRF. These are separate balances. The contract forbids rerolling and changing entries after requesting randomness. A failed fulfillment cannot be replaced by a new random request; diagnose coordinator events/subscription support rather than introducing a reroll. The callback only assigns a claimable prize; a recipient's fallback cannot block winner selection.

## 6. Set the web environment

Inside `web`, copy `.env.example` to `.env.local`, then copy the generated deployment address/block values from `.env.deployments` into it.

Required public values:

```dotenv
NEXT_PUBLIC_CHAIN_ID=84532
NEXT_PUBLIC_RPC=https://YOUR_BROWSER_RPC
NEXT_PUBLIC_LAUNCHPAD=0x...
NEXT_PUBLIC_LENS=0x...
NEXT_PUBLIC_NFT=0x...
NEXT_PUBLIC_MARKET=0x...
NEXT_PUBLIC_VAULT=0x...
NEXT_PUBLIC_RAFFLE=0x...
NEXT_PUBLIC_PREDICTIONS=0x...
NEXT_PUBLIC_IPFS_GATEWAY=https://ipfs.io/ipfs
```

Required private values:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
RPC_URL=https://YOUR_SERVER_RPC
APP_ORIGIN=http://localhost:3000
PINATA_JWT=YOUR_PINATA_JWT
CRON_SECRET=AT_LEAST_32_RANDOM_CHARACTERS
LAUNCHPAD_DEPLOY_BLOCK=...
NFT_DEPLOY_BLOCK=...
MARKET_DEPLOY_BLOCK=...
RAFFLE_DEPLOY_BLOCK=...
PREDICTIONS_DEPLOY_BLOCK=...
INDEXER_CONFIRMATIONS=64
INDEXER_BLOCK_RANGE=2000
```

- `NEXT_PUBLIC_*` values are included in browser code. Set domain/referrer restrictions on browser RPC keys when your provider supports them.
- `APP_ORIGIN` must exactly match the site origin, such as `https://curveball.example`, without a trailing slash. Uploads and free raffle entry verify it.
- Use your managed database provider's appropriate connection string and TLS configuration. The app uses up to three connections per process and disables prepared statements for transaction pooler compatibility.
- Do not add `PRIVATE_KEY` or the raffle publisher key to your web host. The deployed app does not need them.
- The operator console now uses on-chain wallet ownership. The old password login and temporary display-price store were removed; `ADMIN_PASSWORD_SHA256` and `SESSION_SECRET` are not needed.

Generate a cron secret locally:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 7. Start PostgreSQL and initialize it

Local option, from the project root:

```bash
docker compose up -d postgres
```

For a managed database, skip Docker and use its `DATABASE_URL`.

From `web`:

```bash
npm run db:migrate
npm run index
```

Run `npm run index` repeatedly during the initial catch-up until `caughtUp: true`. Each invocation indexes at most five configured block ranges. If the RPC limits logs more tightly, lower `INDEXER_BLOCK_RANGE`. Deployment block values must be real receipt blocks: a later block permanently omits earlier history from the index.

The index uses `(deployment scope, tx hash, log index)` uniqueness, an atomic cursor and a transaction lock. If its saved cursor's block hash changes, it deletes the orphaned index and replays the deployment. Its namespace includes chain and contract addresses. It indexes Launchpad, NFT, marketplace, raffle and prediction events.

The database stores confirmed events; public projections are computed from those rows. This removes RPC scans from profile requests. For a high-volume deployment, add materialized per-wallet projections and pagination over database activity; the current community/profile aggregation reads the deployment's event rows and is intended for an initial rollout.

The member index and social namespace are separate: profile names and messages are keyed to the site origin + chain, while NFT/token stats depend on the configured deployment and confirmed events. If you later add newly deployed contracts to an already-running index, do not assume the old cursor will backfill their earlier transactions. Add them before first activity or intentionally rebuild/replay the event index after backing up the database.

## 8. Run the site and schedule indexing

From `web`:

```bash
npm run dev
```

Open `http://localhost:3000`. Check `/api/health`: it reports contract-code presence, database connectivity and index cursor. It does not verify your VRF subscription balance or Pinata credentials.

Production:

```bash
npm run build
npm start
```

For hosted deployment, use `web` as the app root and set the same web environment variables in hosting **before building**. Regenerated ABIs are included, so the web host does not need to compile Solidity. Rebuild when `NEXT_PUBLIC_*` values change.

Schedule `GET /api/cron/index` every five minutes with:

```text
Authorization: Bearer YOUR_CRON_SECRET
```

A `vercel.json` cron configuration is included. Your hosting plan must support that schedule and the indexer's runtime. Alternatively schedule `npm run index` from a persistent worker. A worker can catch up faster than an HTTP cron for a long history. Monitor failures and cursor age; a stopped indexer makes profiles/gallery/activity stale while wallet contract calls can still execute.

## 9. Try the complete NFT flow

1. Connect the wallet and switch to Base Sepolia.
2. On `/mint`, upload an image. The server sends it to Pinata; the app pins metadata and calls `createNft` with the actual `mintFee`.
3. Confirm the transaction. The NFT is now in the wallet regardless of indexer delay.
4. Run the indexer or wait for cron + confirmation delay. It appears in `/gallery`.
5. Open `/nft/ID`. Approve the marketplace, then submit a separate listing transaction and price. Listing moves the NFT into marketplace escrow.
6. As the seller, the page still shows **cancel** and **update price** controls while the market is the on-chain owner.
7. Connect a second wallet, buy for the on-chain asking price, and confirm. ETH pays the seller/treasury and ownership moves in the same transaction.
8. Check indexed activity after confirmation. The browser cannot fabricate a sale in the database.

Images are fetched by the browser from their content-addressed location. Upload routes have database-backed hourly limits; both the file and metadata count toward 20 pinning requests/hour/IP. Set a trusted reverse proxy that supplies the real client IP, and use provider quotas/WAF controls for a public launch. Gallery metadata failures show a fallback; chain ownership remains authoritative.

## 10. Reputation and fees

Gross trade volume is actual ETH committed before the trading fee, with graduation refunds excluded. Buy and sell volume both count. Fee rate is selected from the trader's volume **before** that trade. Crossing a tier affects the next trade. NFT volume is not included in Launchpad tiers.

| Tier | Lifetime volume | Trading fee | Creator | Direct referral | Indirect referral, if valid | Remaining platform share, with both referrers |
|---|---|---|---|---|---|---|
| Bronze | < 1 ETH | 1.00% | 0.20% | 0.30% | 0.05% | 0.45% |
| Silver | 1 to < 10 ETH | 0.90% | 0.20% | 0.30% | 0.05% | 0.35% |
| Gold | 10 to < 50 ETH | 0.80% | 0.20% | 0.30% | 0.05% | 0.25% |
| Diamond | 50+ ETH | 0.70% | 0.20% | 0.30% | 0.05% | 0.15% |

Wei rounding can change the final split by a few wei. Missing direct referral goes to treasury; missing/invalid indirect referral stays in the platform share. Direct/indirect rates remain unchanged; discounts reduce the platform share. `VAULT_SHARE_BPS` splits the remaining platform amount. Vault routing is set once by the deployer; it cannot later be increased or redirected.

Daily streaks use distinct **UTC calendar days** with Launchpad buys/sells, NFT mints, or direct-referral-attributed trades. Multiple actions in one day count once. Yesterday's streak remains active until today's day finishes. Miss a full day and the displayed current streak becomes zero. Longest streak and event-derived milestone badges remain. Token creation earns First Launch; it is not itself a streak action. The implementation uses calendar days instead of the proposed rolling 24–48-hour rule to avoid double-counting and drifting streak days.

Badges: First Mint, First Launch, Grad Day, Whale Entry (gross single buy >1 ETH), Serial Creator (three graduations), Century (100 Launchpad trades). They are database-derived display achievements, not transferable NFT badges. No streak-only payout.

## 11. Operate the raffle

1. Connect the Raffle owner at `/admin`.
2. Enter a future start time and prize ETH. Open a seven-day round. This deposits the prize immediately.
3. During the round, users can earn trade entries or register free at `/raffle`. Free registration is a signed, single-use, expiring challenge tied to the origin/deployment/round. It requires no gas or wallet ETH.
4. Trade entries are `floor(weekly gross volume / 0.1 ETH)`, capped at 50. The free path grants 50 entries; combined weight is `max(trade entries, free entries)`, capped at 50. Free entrants therefore have access to the same maximum chance as trading entrants.
5. Wait until the entry deadline is finalized on-chain and the indexer covers it.
6. On an operator machine, from `web`, run:

```bash
npm run raffle:publish -- 1
```

This freezes a public database snapshot for round 1 and prints its URL, wallet count and total entry count. Inspect `/api/raffle/snapshot?round=1`.

7. Set `RAFFLE_PUBLISHER_PRIVATE_KEY` **only in the operator CLI environment**, then run:

```bash
npm run raffle:publish -- 1 --broadcast
```

The key must be the raffle owner. Uploads use sorted batches and resume by verifying every already-uploaded entry. A multisig owner must submit the equivalent `appendEntries` transactions through its own wallet tooling rather than this EOA CLI.

8. Verify the full list, then click **Request VRF draw** in `/admin` for that round. No additional entries or rerolls are possible after this.
9. The callback records the weighted winner. That wallet clicks **Claim prize** in `/raffle` and pays claim-transaction gas. Its prize never requires an operator payout transaction.
10. An empty, closed round can be cancelled; its prize becomes claimable by the owner. Nonempty or requested rounds cannot be cancelled.

The entry publisher is trusted to include eligible wallets accurately; randomness does not make eligibility trustless. Snapshot hashes and on-chain entry events permit independent comparison. Per-address caps and signatures do not prove one human per wallet. Publish campaign rules, eligibility, anti-abuse decisions and applicable jurisdiction requirements before public campaigns. The free path alone is not a legal determination.

## 12. Use the vault

Deposits mint nontransferable principal shares at one share per wei. Principal is held in the vault and can be withdrawn; rewards are separate. Before any deposit, withdrawal or reward claim, the vault pulls accrued fees from Launchpad and updates the reward-per-share accumulator. A new deposit cannot claim earlier fees. Fees received while no one is deposited accrue to treasury, not the first depositor. Very small division dust remains in the vault.

The fee rate changes with trader tiers and referral availability. Only the configured portion of Launchpad's platform trading share is routed here. NFT mint/resale fees, graduation fees and prediction fees are **not** automatically routed to the vault. Rewards are not a fixed APY. Do not describe this as guaranteed income.

## 13. Operate predictions

1. On `/admin`, pick two distinct, currently ungraduated tokens from this Launchpad.
2. Set an entry closing time and later expiry, no more than 30 days after entry close.
3. A free match can have an ETH prize deposited by the operator. A staked match has no sponsor prize; users fund its pool.
4. Users pick A or B once per wallet. Picks cannot be changed or added after either token graduates, even if the scheduled closing time has not arrived. Free picks require a wallet transaction and gas, but no stake.
5. After entries close and an outcome exists, anyone calls `settle`. Settlement waits at least one block after a graduation so same-block results cannot be finalized prematurely.
6. The earlier graduation wins. Same-timestamp graduations are a tie. If neither graduates by expiry, or nobody picked the winning side, the match is void.
7. Void staked matches refund each stake, without fees. Void free-match sponsor funds become treasury's claimable balance. Otherwise correct free picks share the prize equally. Correct staked picks share their original winning stakes plus the losing pool, minus the configured fee on the losing pool.
8. Winners/refund recipients claim individually. Repeated claims are rejected. The final winning claimant receives rounding dust. No claim-expiry forfeiture is imposed.

`/community` ranks free prediction accuracy, then the number of resolved matches. Staked/void results do not improve that free leaderboard. The contract cannot prevent a predictor from trading the candidate tokens to influence graduation or using multiple wallets; reward sizing and market rules must account for that.

## 14. Verification and production boundaries

See `TEST_RESULTS.md` for checks actually run on this package. Local contract tests use a mock VRF coordinator and a mock graduation receiver. They validate local state transitions and accounting; they do not establish a successful live Chainlink callback, live Uniswap liquidity deployment, Pinata upload or your hosted database connection. Run the full sequence on Base Sepolia using your own configured services before mainnet.

The original full-balance sell rounding bug and the graduation price calculation overflow for one token ordering were fixed and covered by local regression tests.

Contracts remain unaudited. Commission independent contract review, a Uniswap fork test with actual network addresses, funded VRF test rounds, production database backup/restore tests and jurisdiction-specific review of prizes, revenue share and staked predictions. No blanket claim that these products are legally exempt is made here.

### Troubleshooting

| Symptom | Check |
|---|---|
| Reputation/gallery unavailable | `DATABASE_URL`, migration, deployment blocks, and indexer cursor. |
| Newly minted NFT missing | Wait the confirmation window and run indexer; open `/nft/ID` for direct ownership reads. |
| Image upload 403 | `APP_ORIGIN` equals the browser origin exactly. |
| Image upload 501/502 | Set valid `PINATA_JWT`, check its pinning permissions/quota. |
| RPC log error | Lower `INDEXER_BLOCK_RANGE`, check archive/log access. |
| Tier fee looks old | Rebuild after address changes; read `feeBpsFor(wallet)` on the new Launchpad. |
| NFT seller cannot cancel | Connect original listing seller; use the new market address/ABI with `activeListing`. |
| Admin transaction reverts | Connected wallet must own the relevant contract; check timestamps, token validity and funds. |
| Raffle draw reverts | Consumer not added, wrong chain/subscription/key hash, no subscription funds, or no uploaded entries. |
| Raffle remains pending | Inspect VRF subscription/coordinator events; do not reroll. |
| Prediction settlement says await outcome | No eligible graduation before expiry yet; retry after outcome or expiry. |
| Wallet on wrong network | Use the wallet's Switch to Base Sepolia button. |
