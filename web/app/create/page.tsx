"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAccount, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { decodeEventLog } from "viem";
import { launchpadAbi } from "@/lib/abi";
import { LAUNCHPAD } from "@/lib/chain";
import { useReferral } from "@/lib/referral";
import { ImagePicker } from "@/components/ImagePicker";

export default function Create() {
  const router = useRouter();
  const { isConnected } = useAccount();
  const referrer = useReferral();
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [image, setImage] = useState("");

  const { writeContract, data: hash, isPending, error } = useWriteContract();
  const { data: receipt, isLoading: confirming } = useWaitForTransactionReceipt({
    hash,
    query: { enabled: !!hash },
  });

  useEffect(() => { if (receipt?.status === "success") {
    for (const log of receipt.logs) {
      try {
        const ev = decodeEventLog({ abi: launchpadAbi, ...log });
        if (log.address.toLowerCase() === LAUNCHPAD.toLowerCase() && ev.eventName === "TokenCreated") {
          router.push(`/token/${(ev.args as { token: string }).token}`);
          break;
        }
      } catch {
        // log from another contract
      }
    }
  }

  }, [receipt, router]);

  const ready = isConnected && name.trim() && symbol.trim();

  return (
    <div className="split">
      <div className="panel form">
        <div>
          <h1 style={{ marginBottom: 6 }}>Launch a token</h1>
          <p className="mute small" style={{ margin: 0, maxWidth: "58ch" }}>
            One billion tokens, 800 million of them sold on a curve that starts
            at almost nothing. You pay gas and no more.
          </p>
        </div>

        <div>
          <label className="label" htmlFor="name">Name</label>
          <input
            id="name"
            className="field"
            value={name}
            maxLength={40}
            placeholder="Sunday League"
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div>
          <label className="label" htmlFor="symbol">Ticker</label>
          <input
            id="symbol"
            className="field"
            value={symbol}
            maxLength={10}
            placeholder="SUNDAY"
            onChange={(e) => setSymbol(e.target.value.replace(/\s/g, "").toUpperCase())}
          />
        </div>

        <ImagePicker value={image} onChange={setImage} />

        {error && <p className="err">{error.message.split("\n")[0]}</p>}

        <button
          className="btn btn-buy"
          disabled={!ready || isPending || confirming}
          onClick={() =>
            writeContract({
              address: LAUNCHPAD,
              abi: launchpadAbi,
              functionName: "create",
              args: [name.trim(), symbol.trim(), image.trim(), referrer],
            })
          }
        >
          {confirming
            ? "Confirming"
            : isPending
              ? "Check your wallet"
              : isConnected
                ? "Launch"
                : "Connect a wallet first"}
        </button>
      </div>

      <div className="panel" style={{ padding: 20 }}>
        <h2 style={{ marginBottom: 12 }}>Terms, in full</h2>
        <div className="rows" style={{ marginBottom: 14 }}>
          <div className="row"><span className="mute">Your allocation</span><b>None</b></div>
          <div className="row"><span className="mute">Your head start</span><b>None</b></div>
          <div className="row"><span className="mute">You earn per trade</span><b>0.20%</b></div>
          <div className="row"><span className="mute">Bell rings at</span><b>3 ETH</b></div>
        </div>
        <p className="note">
          You get no free tokens and no early window. If you want the first buy
          you pay the same curve price as a stranger, under the same 0.1 ETH cap
          for the first three blocks. What you do get is 0.20% of every trade on
          your token, forever, claimable on the earnings page.
        </p>
      </div>
    </div>
  );
}
