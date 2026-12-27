# Verification results

Verified locally on 22 September 2026 with Node.js 24, Solidity 0.8.24 and Next.js 15.5.25.

| Check | Result |
|---|---|
| Root `npm run compile` | PASS — contracts compiled with optimizer + IR, frontend ABIs generated. |
| Root `npm test` | PASS — 10 local EVM contract tests. |
| Web `npm test` | PASS — 4 logic/database tests. |
| Web `npm run typecheck` | PASS — route generation and strict TypeScript checks. |
| Web `npm run build` | PASS — production build completed and routes generated. |

## Contract coverage

1. Two-tier fee conservation, all volume tier thresholds and direct-call discounts.
2. Graduation refund accounting, actual volume, graduation timestamps and second-tier self-payment exclusion.
3. Vault principal/reward separation, old rewards before new deposits, complete withdrawals and repeat-configuration rejection.
4. Raffle entry caps, sorted uniqueness, immutable requested snapshots, coordinator authentication, weighted selection, callback replay protection and single prize claim.
5. Staked prediction payout and fee taken from losing pool.
6. Expired prediction refunds and equal free-match sponsor payouts.
7. NFT mint, approval, escrow, repricing, cancellation, sale and owner/listing updates.
8. Graduation price arithmetic under both token orderings.
9. Sell approval/slippage guards and full-balance sell after tier upgrade; regression test for original one-wei reserve overrun.
10. Prediction ties and rejection of entries after a known graduation.

## App/database coverage

- PostgreSQL schema applied twice in an embedded PostgreSQL runtime (PGlite); unique events, one-use challenge deletion and per-round entry uniqueness checked.
- Gross volume tiers, distinct UTC streak days, referral activity and achievement derivation.
- Free prediction ranking excludes staked/void results.
- Quotes use each fee tier, return graduation overpayment and never quote full-sale gross ETH above curve reserves.

The database test does not replace a real hosted PostgreSQL connection test or exercise a live indexer against Base. No live wallets, deployment keys, Pinata account, hosted PostgreSQL instance, funded Chainlink subscription or live Uniswap deployment were supplied. Those integrations must be exercised on Base Sepolia using SETUP.md. No mainnet deployment, external audit, browser-wallet end-to-end test or jurisdictional clearance is claimed.

The production build reports a nonfatal dynamic-dependency warning from the installed viem/ox Tempo module. Ganache used its JavaScript fallback because its optional native uWS binary does not match Node 24. Neither prevented the listed checks from passing.
