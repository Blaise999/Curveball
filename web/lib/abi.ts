export { abi as launchpadAbi } from "./generated/Launchpad";

const tokenView = {
  type: "tuple",
  components: [
    { name: "token", type: "address" }, { name: "name", type: "string" },
    { name: "symbol", type: "string" }, { name: "metadataURI", type: "string" },
    { name: "creator", type: "address" }, { name: "raisedWei", type: "uint256" },
    { name: "tokensSold", type: "uint256" }, { name: "priceWei", type: "uint256" },
    { name: "marketCapWei", type: "uint256" }, { name: "progressBps", type: "uint16" },
    { name: "graduated", type: "bool" },
  ],
} as const;

export const lensAbi = [
  {
    type: "function", name: "page", stateMutability: "view",
    inputs: [{ name: "offset", type: "uint256" }, { name: "limit", type: "uint256" }],
    outputs: [{ name: "out", type: "tuple[]", components: tokenView.components }],
  },
  {
    type: "function", name: "view_", stateMutability: "view",
    inputs: [{ name: "token", type: "address" }],
    outputs: [{ name: "v", type: "tuple", components: tokenView.components }],
  },
  {
    type: "function", name: "closestToBell", stateMutability: "view", inputs: [],
    outputs: [
      { name: "v", type: "tuple", components: tokenView.components },
      { name: "found", type: "bool" },
    ],
  },
  { type: "function", name: "total", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint256" }] },
] as const;

export const erc20Abi = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "", type: "address" }], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "allowance", stateMutability: "view", inputs: [{ name: "", type: "address" }, { name: "", type: "address" }], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ name: "spender", type: "address" }, { name: "value", type: "uint256" }], outputs: [{ name: "", type: "bool" }] },
] as const;
