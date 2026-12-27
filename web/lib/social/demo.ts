const names = [
  "Orbit Sage",
  "Neon Nomad",
  "Pixel Muse",
  "Chain Violet",
  "Echo Atlas",
  "Nova Drift",
  "Mint Theory",
  "Lunar Ghost",
  "Chrome Kid",
  "Solar Bloom",
  "Rare Signal",
  "Velvet Node",
];
export function suggestedProfile() {
  const n = crypto.getRandomValues(new Uint32Array(2));
  return {
    displayName: names[n[0] % names.length],
    username: `${names[n[0] % names.length].toLowerCase().replaceAll(" ", "_")}_${n[1] % 10000}`,
    avatarSeed: n.join("-"),
  };
}
