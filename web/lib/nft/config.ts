export const NFT = (process.env.NEXT_PUBLIC_NFT ?? "0x") as `0x${string}`;
export const MARKET = (process.env.NEXT_PUBLIC_MARKET ?? "0x") as `0x${string}`;

export const nativeEnabled =
  /^0x[\da-f]{40}$/i.test(NFT) && !/^0x0+$/i.test(NFT);
