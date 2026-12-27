import postgres from "postgres";
let connection: ReturnType<typeof postgres> | undefined;
export function db() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured");
  return connection ??= postgres(process.env.DATABASE_URL, { max: 3, prepare: false, idle_timeout: 20, connect_timeout: 10 });
}
export function scope() {
  return [process.env.NEXT_PUBLIC_CHAIN_ID, process.env.NEXT_PUBLIC_LAUNCHPAD, process.env.NEXT_PUBLIC_NFT, process.env.NEXT_PUBLIC_MARKET, process.env.NEXT_PUBLIC_RAFFLE, process.env.NEXT_PUBLIC_PREDICTIONS].join(":").toLowerCase();
}
