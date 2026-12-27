import { loadEnvConfig } from "@next/env";
import { readFileSync } from "node:fs";
import { isAddress } from "viem";
import { serverClient } from "../lib/server/chain";
import { socialScope, socialStore } from "../lib/server/social";
import { validateProfile } from "../lib/social/validation";

loadEnvConfig(process.cwd());
const [mode, filename] = process.argv.slice(2);
if (!(["--messages", "--apply"] as string[]).includes(mode) || !filename) {
  throw new Error("Usage: npm run profiles:seed -- --messages|--apply path/to/profiles.json");
}
const input = JSON.parse(readFileSync(filename, "utf8"));
if (!Array.isArray(input) || input.length > 100) throw new Error("Expected an array of at most 100 profiles");
const seen = new Set<string>();
const entries = input.map((entry) => {
  if (!entry || !isAddress(entry.address)) throw new Error("Each profile needs a valid address");
  const address = entry.address.toLowerCase();
  if (seen.has(address)) throw new Error(`Duplicate address: ${address}`);
  seen.add(address);
  const profile = validateProfile(entry);
  // Every field is bound to the wallet signature, including visibility settings.
  const message = `Curveball profile import\nScope: ${socialScope()}\nAddress: ${address}\nProfile: ${JSON.stringify(profile)}`;
  return { address, profile, message, signature: entry.signature };
});
if (mode === "--messages") {
  for (const e of entries) console.log(JSON.stringify({ address: e.address, username: e.profile.username, message: e.message }));
} else {
  // Verify the whole batch before writing anything. ERC-1271 contract wallets are supported.
  for (const e of entries) {
    if (typeof e.signature !== "string" || !/^0x[0-9a-fA-F]+$/.test(e.signature) ||
      !await serverClient().verifyMessage({ address: e.address as `0x${string}`, message: e.message, signature: e.signature as `0x${string}` }))
      throw new Error(`Wallet authorization missing or invalid: ${e.address}`);
  }
  const store = socialStore();
  for (const e of entries) {
    if (await store.member(e.address)) throw new Error(`Profile already exists: ${e.address}. Existing members must edit their own profile.`);
  }
  for (const e of entries) {
    await store.save(e.address, e.profile);
    console.log(`Imported @${e.profile.username} (${e.address})`);
  }
}
