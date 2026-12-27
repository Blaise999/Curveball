"use client";

import { useState, useEffect } from "react";
import {
  useAccount,
  useReadContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { launchpadAbi } from "@/lib/abi";
import { LAUNCHPAD } from "@/lib/chain";
import { eth } from "@/lib/format";

export default function Earnings() {
  const { address, isConnected } = useAccount();
  const [copied, setCopied] = useState(false);

  const { data: owed, refetch } = useReadContract({
    address: LAUNCHPAD,
    abi: launchpadAbi,
    functionName: "claimable",
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });

  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
    query: { enabled: !!hash },
  });

  useEffect(() => { if (isSuccess) refetch(); }, [isSuccess, refetch]);

  const amount = (owed as bigint | undefined) ?? 0n;
  const link =
    typeof window !== "undefined" && address
      ? `${window.location.origin}/?ref=${address}`
      : "";

  return (
    <div className="split">
      <div className="stack">
        <div className="panel" style={{ padding: 22 }}>
          <p className="mute small" style={{ margin: "0 0 6px" }}>Ready to claim</p>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 18 }}>
            <span className="num num-xl">{eth(amount, 4)}</span>
            <span className="mute num num-md">ETH</span>
          </div>

          {error && <p className="err" style={{ marginBottom: 12 }}>{error.message.split("\n")[0]}</p>}

          <button
            className="btn btn-bell"
            disabled={!isConnected || amount === 0n || isPending || confirming}
            onClick={() =>
              writeContract({
                address: LAUNCHPAD,
                abi: launchpadAbi,
                functionName: "claim",
              })
            }
          >
            {confirming
              ? "Confirming"
              : isPending
                ? "Check your wallet"
                : amount === 0n
                  ? "Nothing to claim yet"
                  : "Claim"}
          </button>
        </div>

        <div className="panel" style={{ padding: 22 }}>
          <h2 style={{ marginBottom: 6 }}>Your referral link</h2>
          <p className="small mute" style={{ margin: "0 0 14px", maxWidth: "58ch" }}>
            Anyone who arrives here through this link is attributed to you
            permanently, on the first trade they make. You earn 0.30% of
            everything they trade after that, on every token.
          </p>

          <div style={{ display: "flex", gap: 8 }}>
            <input className="field" readOnly value={link} placeholder="Connect a wallet to get your link" />
            <button
              className="btn btn-quiet"
              disabled={!link}
              onClick={() => {
                navigator.clipboard.writeText(link);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      </div>

      <div className="panel" style={{ padding: 20 }}>
        <h2 style={{ marginBottom: 12 }}>Trading fee split</h2>
        <div className="rows" style={{ marginBottom: 14 }}>
          <div className="row"><span className="mute">Platform</span><b>Remainder after rewards</b></div>
          <div className="row"><span className="mute">Referrer</span><b>0.30%</b></div>
          <div className="row"><span className="mute">Second-tier referrer</span><b>0.05%</b></div>
          <div className="row"><span className="mute">Token creator</span><b>0.20%</b></div>
        </div>
        <p className="note">
          Your direct referral earns 0.30% of their trading volume. Their referrals can earn you a second-level 0.05%. Trader tier discounts reduce the platform share. A configured portion of that share funds the vault.
        </p>
      </div>
    </div>
  );
}
