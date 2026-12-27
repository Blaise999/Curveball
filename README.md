# Curveball on Cloudflare Workers

Connect this repository to **Workers Builds**. The app uses server routes. Choose branch `main`, root directory `web`, and Worker name `curveball` (also used by the self-reference in `wrangler.jsonc`). Use Node 24 and install dependencies with `npm ci`.

- Build command — `npm run build:cloudflare`
- Deploy command — `npm run deploy`

Set the browser-visible `NEXT_PUBLIC_*` variables from [web/.env.example](web/.env.example) in the **build** environment and mirror them in Worker runtime variables. Use your deployed contract addresses and the matching chain ID. Rebuild after changes. Zero addresses disable features.

Set `APP_ORIGIN` to the exact HTTPS origin without a trailing slash. Configure runtime secrets for `DATABASE_URL` (external PostgreSQL with TLS), `RPC_URL`, `PINATA_JWT` and `CRON_SECRET`. Set the deployment blocks and indexing options. Follow [AUTH_SETUP.md](AUTH_SETUP.md) for optional login providers and callback URLs. Keep private signing keys off the Worker and out of GitHub.

Run `npm run db:migrate` from web with DATABASE_URL set before enabling accounts. For marketplace updates schedule an external HTTPS GET to `/api/cron/index` every five minutes with an Authorization header of `Bearer <CRON_SECRET>`. Cloudflare does not run vercel.json schedules. Check the deployment logs for Worker size limits and verify authentication, database access and indexing against your configured services.

# Account sign-in update

Start with [AUTH_SETUP.md](AUTH_SETUP.md) to enable the new splash, Google/GitHub/email sign-in and wallet linking. Existing contract setup remains below.

# Curveball social redesign

Start with **BASE_MAINNET_SETUP.md** for the Base Mainnet deployment walkthrough. **SOCIAL_SETUP.md** covers wallet onboarding, profiles, Explore, connections and messages. **SETUP.md** is the detailed reference.

# Curveball

Base token launchpad, NFT marketplace, on-chain fee tiers and two-level referrals, indexed reputation and streaks, VRF raffle, ETH fee-share vault, and free/staked graduation predictions.

**Start with [SETUP.md](SETUP.md).** It explains every environment variable, deployment order, database migration, cron, NFT flow, and reward operation.

- Contracts: `src/`
- Node deploy/compiler scripts: `scripts/`
- Local EVM contract tests: `tests/`
- Next.js app: `web/`
- PostgreSQL schema: `web/db/schema.sql`
- Indexer and raffle snapshot publisher: `web/scripts/`
- Root deployment variables: `.env.example`
- Frontend/backend variables: `web/.env.example`
- Verification: `TEST_RESULTS.md`

```bash
npm ci
npm run compile
npm test
```

In `web`, run `npm ci`, configure `.env.local`, then `npm run db:migrate`, `npm run index` and `npm run dev`.

Environment templates target Base Mainnet (8453), the network used by Aurora. Mainnet transactions spend real ETH; contracts remain unaudited. Downloading this package does not deploy or fund it. Original Foundry sources are retained for reference; use the root npm scripts for this expanded suite.
