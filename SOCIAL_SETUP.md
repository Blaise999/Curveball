# Curveball — profiles, discovery and messages

This package's templates target **Base Mainnet (8453)**. Follow BASE_MAINNET_SETUP.md for the complete mainnet setup; the Sepolia example below is optional test-network configuration. Keep the web chain, server RPC and wallet network consistent.

This edition redesigns the existing Curveball app using the Aurora reference's collector-dashboard approach. Aurora itself is unchanged. Existing contracts, token trading, NFT minting/marketplace, rewards and operator pages remain in this project.

## Start locally (Windows / VS Code)

Open the extracted `launchpad` folder in VS Code, then Terminal → New Terminal.

```powershell
cd web
npm ci
```

Keep your existing `web/.env.local` when replacing the project. If this is a fresh install, copy `.env.example` to `.env.local` inside `web` and edit it. Do not overwrite real credentials with placeholders.

The minimum settings for real profiles, connections and messaging are:

```dotenv
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/curveball
APP_ORIGIN=http://localhost:3000
NEXT_PUBLIC_CHAIN_ID=84532
NEXT_PUBLIC_RPC=https://sepolia.base.org
RPC_URL=https://sepolia.base.org
```

Use your own PostgreSQL credentials and RPC endpoint. For an existing deployment, retain its existing chain and origin. `84532` is Base Sepolia; `8453` is Base mainnet. The RPC must match the selected chain. On production, set APP_ORIGIN to the exact HTTPS origin. Using localhost vs 127.0.0.1 or another port changes the origin. Social identities are scoped by APP_ORIGIN + chain; changing either opens a separate social namespace, so plan a database scope migration when moving an established community to another domain.

Run the additive, repeatable migration against your database:

```powershell
npm run db:migrate
npm run dev
```

Open http://localhost:3000. PostgreSQL must be running (the existing root `docker-compose.yml` can provide local Postgres). There is no new social API key, JWT signing secret or contract to deploy. Sessions use random tokens whose hashes are stored in PostgreSQL.

For actual NFT collections and reputation, retain all contract addresses and deployment blocks in `.env.local`, then run `npm run index` until caught up. Pinata and the existing contract configuration are still necessary for NFT uploads/mints. See SETUP.md for the full dapp setup. The social account features do not need the contracts deployed first.

The prior font issue is handled by `npm ci` in **web**, which installs both declared Fontsource packages. `@next/env` is now directly declared too.

## Member flow

1. Connect a wallet. The app opens `/profile`.
2. Sign the gas-free sign-in message. It is bound to the app domain, chain, nonce and five-minute expiration. A signature never requests token approvals or spending authority.
3. Choose display name, unique lowercase handle, bio and role. Generate a suggested identity/avatar or enter your own details. Generated names are checked for uniqueness at save time.
4. Pick one of six covers and a generated avatar; optionally use an HTTPS avatar URL and website.
5. Choose discoverability, profile collection/activity visibility, and who can send messages. Save.
6. Visit Explore, open a member and send a connection request. The recipient accepts in Messages → Connections.
7. Message accepted connections. Members may instead open messaging to all signed-in members or close their inbox.

Reconnect and sign in to the same wallet to recover the same identity. Profiles and messages persist in PostgreSQL, not localStorage. An account change hides the previous account's private UI until the new wallet signs in. Sign out & disconnect revokes the active session. Sessions expire after seven days.

## Pages

| Route | Purpose |
| --- | --- |
| `/` | New discovery landing page and existing live launch board |
| `/profile` | Your private dashboard, or first-connect setup |
| `/u/your_handle` | Shareable public identity, NFT collection, launches/trades, rewards and activity |
| `/u/your_handle?view=public` | Owner's public-view preview; respects hidden profile sections |
| `/settings` | Edit profile, cover/avatar and privacy preferences |
| `/explore` | Search/filter wallet-backed members by name, handle or role |
| `/messages` | Inbox, connection requests, accepted connections, blocked users |
| `/reputation` | Existing wallet reputation lookup (still available) |

## Public versus private

| Data | Visibility |
| --- | --- |
| Name, handle, bio, role, avatar, cover, website, wallet address, join date, connection count | Public by direct profile link |
| Listing in Explore | Member can turn it off; this does not disable the direct profile link |
| Profile NFT collection / created works | Optional public section; visible to owner on their dashboard |
| Profile launches, traded-token history, trading stats, referral earnings, predictions, streaks, badges and activity | Optional public section; visible to owner on their dashboard |
| Wallet balance card and earnings shortcuts | Owner dashboard only; underlying blockchain information remains public |
| Pending connection requests and connection list | Signed-in account only |
| Message text and read status | Conversation participants only, checked server-side |
| Privacy settings, session tokens, login challenges | Not returned by public profile endpoints |

Hiding a section is a presentation preference, not blockchain confidentiality. Existing gallery and wallet reputation lookup show public chain data. Blocking prevents connection requests and messaging in both directions and removes the existing connection. It cannot stop someone viewing a public profile while signed out. Unblocking does not restore the old connection automatically.

Messages are ordinary private server-stored text, **not end-to-end encrypted**. Database operators can access stored messages. There are no attachments, push notifications, external message delivery, group chats or moderation/reporting dashboard in this edition. Clients poll active threads every five seconds and inboxes every ten seconds. Both participants must have saved real profiles. A closed inbox rejects new messages without deleting history.

## Populating launch profiles

Explore contains only saved wallet-backed profiles; there is no preview-account tab or artificial NFT art. Members can generate a name/avatar during onboarding, then save it with a wallet sign-in. An operator can also prepare many profiles via `web/examples/profiles.json`: copy it outside the project, put in addresses of wallets you control, and use `npm run profiles:seed -- --messages path/to/profiles.json` from `web` to print the exact authorization message for each wallet. Sign each message with its corresponding wallet, paste signatures into the JSON, then run `npm run profiles:seed -- --apply path/to/profiles.json`. This validates every signature before inserting and refuses to overwrite an existing member. Keep private keys and signed import files out of your public repository. For a contract wallet, sign according to its ERC-1271 support.

Alternatively, connect each wallet in the browser, sign in and create its profile normally. Each account can then mint an actual NFT from `/mint` using that wallet. The Created and Transfer logs drive its creator/collection view; minting from one admin wallet cannot make an unrelated wallet appear to have created or own the NFT. A profile can exist without trading or NFTs, but those empty states stay empty until real events occur. Do not represent operator-controlled accounts as independent people or fabricate their trades/connections.

The owner’s `/profile` contains a “View as public visitor” link. It requests the public API projection and hides owner-only cards and editing controls. `showActivity` also controls public token/reward sections; `showCollection` controls NFT tabs. Blockchain transactions remain publicly inspectable regardless of these presentation switches.

## Operation and boundaries

- Use HTTPS in production. Session cookies are HttpOnly, SameSite=Lax and Secure on HTTPS origins.
- Wallet signatures are verified against the server-stored message. Nonces are browser-bound, single-use and expire after five minutes. Mutations require the exact allowed Origin.
- Parameterized SQL and wallet-authoritative ownership checks apply to updates, connections and messages. Member addresses never come from an untrusted client `sender` field.
- Configure your ingress to overwrite forwarded IP headers; the existing rate limiter reads x-forwarded-for. Apply edge limits for public API traffic. Messages also have an account-based database quota, 15/minute, and a 2,000-character limit.
- Profiles have 24-character handles, 40-character display names, 280-character bios, HTTPS-only links, and database-enforced handle uniqueness.
- The database credentials must stay server-only. If using Supabase, use the PostgreSQL connection string with server-managed tables; do not expose these social tables through public client credentials or a public REST schema. This app accesses them through its authorized server routes. The migration enables row-level security on social tables with no public-client policies. Use the table-owning or service database role on the server; ordinary client roles cannot read these tables.
- Back up PostgreSQL. UI conversations list the most recent 100 threads and the connection list currently caps at 200; large communities will need cursor pagination and database rollups for the existing event aggregation.
- Profile metadata images are HTTPS URLs or local generated SVG components. Avatar uploads to storage are not added; the existing NFT pinning flow remains separate.
- No SMTP, wallet private key, seed phrase, or paid chat provider is required for the social layer.

## Verification

Run from `web`:

```powershell
npm run typecheck
npm test
npm run build
```

The integration tests execute the actual social service queries against embedded PostgreSQL. They cover duplicate handles, discovery privacy, request acceptance rules, third-party inbox/thread isolation, message policies, read status, blocking/unblocking, scope isolation, and validation. Embedded PostgreSQL tests are sequential; production advisory-lock concurrency is not simulated. Contract sources were not changed for this edition. Live wallet-provider/hosted-database/chain integrations still require verification in your deployment.
