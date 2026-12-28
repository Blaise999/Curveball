"use client";

import { useEffect, useState } from "react";
import {
  useAccount,
  useReadContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { nftAbi } from "@/lib/nft/abi";
import { NFT, nativeEnabled } from "@/lib/nft/config";
import { eth } from "@/lib/format";
import { useEthUsd } from "@/lib/nft/useEthUsd";
import { ImagePicker } from "@/components/ImagePicker";
import { MoneyWarning } from "@/components/nft/MoneyWarning";

export default function MintPage() {
  if (!nativeEnabled)
    return (
      <div className="panel empty">
        <h1>Minting is not available yet</h1>
        <p>Curveball’s NFT contract is not connected.</p>
        <a className="btn btn-buy" href="/gallery">
          Browse artwork
        </a>
      </div>
    );
  return <MintForm />;
}
function MintForm() {
  const { isConnected } = useAccount();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState("");
  const [tokenUri, setTokenUri] = useState("");
  const [pinning, setPinning] = useState(false);
  const [pinError, setPinError] = useState("");

  const ethUsd = useEthUsd();

  const { data: fee } = useReadContract({
    address: NFT,
    abi: nftAbi,
    functionName: "mintFee",
  });
  const { data: active } = useReadContract({
    address: NFT,
    abi: nftAbi,
    functionName: "mintActive",
  });
  const { data: minted } = useReadContract({
    address: NFT,
    abi: nftAbi,
    functionName: "totalMinted",
  });

  const {
    writeContract,
    data: hash,
    isPending,
    error,
    reset,
  } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
    query: { enabled: !!hash },
  });

  // Once confirmed, hand the tx hash to the server, which verifies on-chain
  // before recording anything. The mint is already real regardless; this just
  // keeps the off-chain record honest.
  useEffect(() => {
    if (isSuccess && hash) {
      fetch("/api/nft/record", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ txHash: hash, kind: "mint" }),
      }).catch(() => {});
    }
  }, [isSuccess, hash]);

  const mintFee = (fee as bigint | undefined) ?? 0n;

  // Pin the metadata JSON to IPFS, then mint with the resulting URI. The token's
  // metadata is content-addressed so it can't be swapped after mint.
  async function buildAndMint() {
    reset();
    setPinError("");
    setPinning(true);
    try {
      const res = await fetch("/api/nft/metadata", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          image,
        }),
      });
      const data = (await res.json()) as { uri?: string; error?: string };
      if (!res.ok || !data.uri) {
        setPinError(data.error ?? "Couldn't prepare metadata.");
        return;
      }
      setTokenUri(data.uri);
      writeContract({
        address: NFT,
        abi: nftAbi,
        functionName: "createNft",
        args: [data.uri],
        value: mintFee,
      });
    } catch {
      setPinError("Couldn't prepare metadata. Check your connection.");
    } finally {
      setPinning(false);
    }
  }

  const ready =
    isConnected && name.trim() && image && active === true && fee !== undefined;

  if (isSuccess) {
    return (
      <div className="panel gate" data-lit="volt">
        <h1>Minted</h1>
        <p className="small mute" style={{ margin: 0 }}>
          Your NFT is on-chain and in your wallet. It&apos;ll show up in the
          gallery and on your profile.
        </p>
        <a className="btn btn-buy" href="/gallery">
          See the gallery
        </a>
      </div>
    );
  }

  return (
    <div className="split">
      <div className="panel form">
        <div>
          <h1 style={{ marginBottom: 6 }}>Mint an NFT</h1>
          <p className="mute small" style={{ margin: 0, maxWidth: "56ch" }}>
            Your artwork, minted straight to your wallet on Base. You pay the
            mint fee and gas, nothing else.
          </p>
        </div>

        <div>
          <label className="label" htmlFor="name">
            Name
          </label>
          <input
            id="name"
            className="field"
            maxLength={60}
            value={name}
            placeholder="Untitled #1"
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div>
          <label className="label" htmlFor="desc">
            Description
          </label>
          <input
            id="desc"
            className="field"
            maxLength={280}
            value={description}
            placeholder="Optional"
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <ImagePicker value={image} onChange={setImage} />

        <MoneyWarning kind="mint" />

        {pinError && <p className="err">{pinError}</p>}
        {error && <p className="err">{error.message.split("\n")[0]}</p>}
        {active === false && (
          <p className="err">Minting is paused right now.</p>
        )}

        <button
          className="btn btn-buy"
          disabled={!ready || pinning || isPending || confirming}
          onClick={buildAndMint}
        >
          {pinning
            ? "Preparing…"
            : confirming
              ? "Confirming"
              : isPending
                ? "Check your wallet"
                : isConnected
                  ? `Mint for ${eth(mintFee, 4)} ETH`
                  : "Connect a wallet first"}
        </button>
      </div>

      <div className="panel mint-stage" data-lit="flame">
        <div>
          <p className="mute small" style={{ margin: "0 0 8px" }}>
            Mint fee
          </p>
          <div className="mint-fee-row">
            <span className="num num-xl">{eth(mintFee, 4)}</span>
            <span className="mute num num-md">ETH</span>
          </div>
          {ethUsd && (
            <p className="usd" style={{ marginTop: 6 }}>
              ≈ ${((Number(mintFee) / 1e18) * ethUsd).toFixed(2)}
            </p>
          )}
        </div>

        <p className="supply">
          {minted !== undefined
            ? `${(minted as bigint).toString()} minted so far`
            : "—"}
        </p>
      </div>
    </div>
  );
}
