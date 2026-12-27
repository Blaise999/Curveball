/**
 * Mirrors Launchpad.sol exactly. Quotes render as you type instead of waiting
 * on an RPC round trip — on a board where the price moves every block, a
 * 400ms lag on the number you're about to commit to is the difference between
 * a usable app and a frustrating one.
 *
 * If you change a constant in the contract, change it here. There is a test
 * that diffs the two (see test/curve.parity.test.ts).
 */

export const TOTAL_SUPPLY = 1_000_000_000n * 10n ** 18n;
export const CURVE_SUPPLY = 800_000_000n * 10n ** 18n;
export const LP_SUPPLY = 200_000_000n * 10n ** 18n;

export const VIRTUAL_ETH_0 = 1_024_000_000_000_000_000n; // 1.024 ETH
export const VIRTUAL_TOKENS_0 = 1_073_000_000n * 10n ** 18n;

export const GRADUATION_TARGET = 3n * 10n ** 18n;

export const FEE_BPS = 100n; // 1%
export const SNIPE_WINDOW_BLOCKS = 3n;
export const SNIPE_MAX_BUY = 10n ** 17n; // 0.1 ETH

export type Reserves = {
  virtualEth: bigint;
  virtualTokens: bigint;
  realEth: bigint;
  tokensSold: bigint;
};

export const freshReserves = (): Reserves => ({
  virtualEth: VIRTUAL_ETH_0,
  virtualTokens: VIRTUAL_TOKENS_0,
  realEth: 0n,
  tokensSold: 0n,
});

export function quoteBuy(r: Reserves, ethIn: bigint, feeBps = FEE_BPS) {
  if (ethIn <= 0n) return { tokensOut: 0n, fee: 0n, refund: 0n, fillsCurve: false };

  let fee = (ethIn * feeBps) / 10_000n;
  let ethNet = ethIn - fee;

  const k = r.virtualEth * r.virtualTokens;
  const remaining = CURVE_SUPPLY - r.tokensSold;

  let tokensOut = ethNet * r.virtualTokens / (r.virtualEth + ethNet);
  let refund = 0n;
  let fillsCurve = false;

  if (tokensOut >= remaining) {
    fillsCurve = true;
    tokensOut = remaining;
    const denominator = r.virtualTokens - remaining;
    const ethExact = (k + denominator - 1n) / denominator - r.virtualEth;
    const feeExact = (ethExact * feeBps) / (10_000n - feeBps);
    refund = ethIn - ethExact - feeExact;
    fee = feeExact;
    ethNet = ethExact;
  }

  return { tokensOut, fee, refund, fillsCurve, ethNet };
}

export function quoteSell(r: Reserves, tokensIn: bigint, feeBps = FEE_BPS) {
  if (tokensIn <= 0n) return { ethOut: 0n, fee: 0n };
  const k = r.virtualEth * r.virtualTokens;
  const gross = tokensIn * r.virtualEth / (r.virtualTokens + tokensIn);
  const fee = (gross * feeBps) / 10_000n;
  return { ethOut: gross - fee, fee, gross };
}

export function applyBuy(r: Reserves, ethNet: bigint, tokensOut: bigint): Reserves {
  return {
    virtualEth: r.virtualEth + ethNet,
    virtualTokens: r.virtualTokens - tokensOut,
    realEth: r.realEth + ethNet,
    tokensSold: r.tokensSold + tokensOut,
  };
}

/** Marginal price in wei per whole token. */
export function price(r: Reserves): bigint {
  return (r.virtualEth * 10n ** 18n) / r.virtualTokens;
}

export function marketCapWei(r: Reserves): bigint {
  return (price(r) * TOTAL_SUPPLY) / 10n ** 18n;
}

/** 0..1 toward the bell. */
export function progress(realEth: bigint): number {
  if (realEth >= GRADUATION_TARGET) return 1;
  return Number((realEth * 10_000n) / GRADUATION_TARGET) / 10_000;
}

/**
 * Sample points for the curve preview. Returns supply-sold vs price, plus where
 * the given reserves currently sit on it.
 */
export function curveShape(samples = 60) {
  const pts: { sold: number; price: number }[] = [];
  const k = VIRTUAL_ETH_0 * VIRTUAL_TOKENS_0;
  for (let i = 0; i <= samples; i++) {
    const sold = (CURVE_SUPPLY * BigInt(i)) / BigInt(samples);
    const vTok = VIRTUAL_TOKENS_0 - sold;
    const vEth = k / vTok;
    pts.push({
      sold: i / samples,
      price: Number((vEth * 10n ** 18n) / vTok) / 1e18,
    });
  }
  return pts;
}
