export function eth(wei: bigint, dp = 3): string {
  const neg = wei < 0n;
  const v = neg ? -wei : wei;
  const whole = v / 10n ** 18n;
  const frac = ((v % 10n ** 18n) * 10n ** BigInt(dp)) / 10n ** 18n;
  const s = `${whole}.${frac.toString().padStart(dp, "0")}`;
  return neg ? `-${s}` : s;
}

/** Market caps span five orders of magnitude on a curve. Compact or nothing. */
export function usd(wei: bigint, ethPrice: number): string {
  const v = (Number(wei) / 1e18) * ethPrice;
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}m`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}k`;
  return `$${v.toFixed(0)}`;
}

export function tokens(wei: bigint): string {
  const v = Number(wei) / 1e18;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}m`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return v.toFixed(2);
}

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function ago(ts: number): string {
  const s = Math.max(0, Math.floor(Date.now() / 1000) - ts);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

export function parseEth(input: string): bigint {
  if (!input || !/^\d*\.?\d*$/.test(input)) return 0n;
  const [w = "0", f = ""] = input.split(".");
  return BigInt(w || 0) * 10n ** 18n + BigInt((f + "0".repeat(18)).slice(0, 18) || 0);
}
