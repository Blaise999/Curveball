import { createPublicClient, http, isAddress, zeroAddress } from "viem";
import { base, baseSepolia } from "viem/chains";
export function serverClient() {
 const id = Number(process.env.NEXT_PUBLIC_CHAIN_ID || 84532);
 if (id !== 8453 && id !== 84532) throw new Error("Unsupported chain");
 const rpc = process.env.RPC_URL || process.env.REPUTATION_RPC_URL || process.env.NEXT_PUBLIC_RPC;
 if (!rpc) throw new Error("RPC_URL is required");
 return createPublicClient({chain:id === 8453 ? base : baseSepolia,transport:http(rpc)});
}
export function contractAddress(value: string | undefined): `0x${string}` {
 if (!value || !isAddress(value) || value === zeroAddress) throw new Error("Contract is not configured");
 return value;
}
