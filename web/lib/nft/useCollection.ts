"use client";
import { nativeEnabled } from "./config";
import type { Edition } from "./basepaint";
import { useQuery } from "@tanstack/react-query";
export type Item = {
  tokenId: bigint;
  owner: `0x${string}`;
  name: string;
  image: string;
  description: string;
  listingId?: bigint;
  price?: bigint;
  seller?: `0x${string}`;
};
const gateway = (uri: string) =>
  uri.startsWith("ipfs://")
    ? `${process.env.NEXT_PUBLIC_IPFS_GATEWAY || "https://ipfs.io/ipfs"}/${uri.slice(7)}`
    : /^https?:\/\//.test(uri)
      ? uri
      : "";
export function useCollection(
  offset = 0,
  profile?: string,
  mode = "collected",
) {
  const query = useQuery({
    queryKey: ["collection", offset, profile, mode],
    refetchInterval: profile || nativeEnabled ? 30000 : false,
    queryFn: async () => {
      const res = await fetch(
        `/api/nft/list?offset=${offset}${profile ? `&profile=${encodeURIComponent(profile)}&mode=${mode}` : ""}`,
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const items = await Promise.all(
        data.items.map(
          async (row: {
            tokenId: string;
            owner: `0x${string}`;
            uri: string;
            listingId?: string;
            price?: string;
            seller?: `0x${string}`;
          }): Promise<Item> => {
            let meta: { name?: string; description?: string; image?: string } =
              {};
            try {
              const r = await fetch(gateway(row.uri), {
                signal: AbortSignal.timeout(8000),
              });
              if (r.ok) meta = await r.json();
            } catch {}
            return {
              tokenId: BigInt(row.tokenId),
              owner: row.owner,
              name: meta.name || `NFT #${row.tokenId}`,
              image: gateway(meta.image || ""),
              description: meta.description || "",
              listingId: row.listingId ? BigInt(row.listingId) : undefined,
              price: row.price ? BigInt(row.price) : undefined,
              seller: row.seller,
            };
          },
        ),
      );
      return {
        items,
        featured: data.featured as Edition[] | undefined,
        nextOffset: data.nextOffset as number | null,
      };
    },
  });
  return {
    featured: query.data?.featured,
    items: query.data?.items || [],
    nextOffset: query.data?.nextOffset,
    loading: query.isLoading,
    error: query.error?.message || "",
  };
}
