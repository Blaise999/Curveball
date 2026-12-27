import { createConfig, http, injected } from "wagmi";
import { base, baseSepolia } from "wagmi/chains";

const chainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 84532);
export const chain = chainId === 8453 ? base : baseSepolia;

export const LAUNCHPAD = (process.env.NEXT_PUBLIC_LAUNCHPAD ?? "0x0000000000000000000000000000000000000000") as `0x${string}`;
export const LENS = (process.env.NEXT_PUBLIC_LENS ?? "0x0000000000000000000000000000000000000000") as `0x${string}`;

export const ZERO = "0x0000000000000000000000000000000000000000" as const;

export const config = createConfig({
  chains: [chain],
  connectors: [injected()],
  transports: { [chain.id]: http(process.env.NEXT_PUBLIC_RPC) } as Record<typeof chain.id, ReturnType<typeof http>>,
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof config;
  }
}
