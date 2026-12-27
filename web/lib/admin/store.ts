/**
 * Admin price/listing store.
 *
 * Prices set here are DISPLAY/ASKING prices the admin manages — the actual
 * charge always happens on-chain (the NFT contract's mintFee, the market
 * contract's listing price). This store never records that a sale happened;
 * only /api/nft/record does that, and only after verifying the chain. Keeping
 * those two responsibilities apart is deliberate: an admin panel that can write
 * "sold" without a transaction is how the Aurora original went wrong.
 *
 * Swap this for Supabase in production; the interface is what matters.
 */

export type PriceRow = {
  tokenId: string;
  priceEth: number;
  mintFeeEth: number;
  listed: boolean;
};

const mem = new Map<string, PriceRow>();

export const priceStore = {
  all(): PriceRow[] {
    return [...mem.values()].sort((a, b) => Number(a.tokenId) - Number(b.tokenId));
  },
  upsert(row: PriceRow) {
    mem.set(row.tokenId, row);
    return row;
  },
  bulk(rows: PriceRow[]) {
    for (const r of rows) mem.set(r.tokenId, r);
    return rows.length;
  },
};
