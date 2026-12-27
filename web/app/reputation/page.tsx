"use client";

import { useAccount } from "wagmi";
import { useEffect, useState } from "react";
import { formatEther } from "viem";

type Profile = { tier: string; volumeWei: string; trades: number; launches: number; mints: number; graduatedCount: number; currentStreak: number; longestStreak: number; badges: string[]; indexedToBlock: string; feeDiscountActive: boolean };
export default function Reputation() {
  const { address: wallet } = useAccount();
  const [lookup, setLookup] = useState("");
  useEffect(() => { setLookup(new URLSearchParams(window.location.search).get("address") || ""); }, []);
  const address = lookup || wallet;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!address) { setProfile(null); return; }
    const controller = new AbortController();
    setProfile(null); setError("");
    fetch(`/api/reputation/${address}`, { signal: controller.signal }).then(async r => { const data = await r.json(); if (!r.ok) throw new Error(data.error); return data; }).then(setProfile).catch(e => { if (e.name !== "AbortError") setError(e.message); });
    return () => controller.abort();
  }, [address]);
  return <main className="panel" style={{ padding: 24, maxWidth: 760, margin: "32px auto" }}>
    <h1>Reputation</h1><label>Wallet address<input className="field" value={lookup} placeholder={wallet || "0x…"} onChange={e=>setLookup(e.target.value)}/></label>
    {!address ? <p>Connect your wallet to see your activity.</p> : error ? <p className="err">{error}</p> : !profile ? <p>Reading on-chain activity…</p> : <>
      <h2>{profile.tier} · {Number(formatEther(BigInt(profile.volumeWei))).toFixed(3)} ETH traded</h2>
      <p>🔥 {profile.currentStreak} day streak · longest {profile.longestStreak} days</p>
      <p>{profile.trades} trades · {profile.launches} launches · {profile.graduatedCount} graduations · {profile.mints} mints</p>
      <h3>Badges</h3><p>{profile.badges.length ? profile.badges.join(" · ") : "Earn your first badge by trading, launching or minting."}</p>
      <p className="mute small">Trading fees: Bronze 1%, Silver 0.9%, Gold 0.8%, Diamond 0.7%. The contract applies your current tier. Indexed ranks can lag behind recent trades. Scanned through block {profile.indexedToBlock}.</p>
    </>}
  </main>;
}
