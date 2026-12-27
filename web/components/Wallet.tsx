"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { short } from "@/lib/format";
import { chain } from "@/lib/chain";
import { useSocial } from "./social/SocialProvider";
import { Avatar, Icon } from "./social/Identity";
export function Wallet() {
  const router = useRouter();
  const { address, isConnected, chainId } = useAccount(),
    { connect, connectors, isPending, error } = useConnect(),
    { disconnect } = useDisconnect(),
    { switchChain, isPending: switching } = useSwitchChain(),
    { session, signOut } = useSocial();
  const [open, setOpen] = useState(false),
    [logoutError, setLogoutError] = useState("");
  if (isConnected && address)
    return (
      <div className="wallet-control">
        {chainId !== chain.id && (
          <button
            className="mini-btn"
            disabled={switching}
            onClick={() => switchChain({ chainId: chain.id })}
          >
            Switch network
          </button>
        )}
        <button
          className="wallet-pill"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Avatar
            seed={session.profile?.avatarSeed || address}
            url={session.profile?.avatarUrl}
            size={28}
          />
          <span>{session.profile?.displayName || short(address)}</span>
          <span>⌄</span>
        </button>
        {open && (
          <div className="wallet-menu">
            <span className="small mute">{short(address)}</span>
            <Link href="/profile" onClick={() => setOpen(false)}>
              My profile ↗
            </Link>
            <Link href="/settings" onClick={() => setOpen(false)}>
              Profile settings
            </Link>
            <button
              onClick={async () => {
                try {
                  await signOut();
                  disconnect();
                  setOpen(false);
                } catch {
                  setLogoutError(
                    "Could not close your session. Retry before leaving a shared device.",
                  );
                }
              }}
            >
              Sign out & disconnect
            </button>
            {logoutError && <p className="err">{logoutError}</p>}
          </div>
        )}
      </div>
    );
  return (
    <div className="wallet-control">
      <button
        className="btn btn-buy"
        disabled={isPending || !connectors[0]}
        onClick={() =>
          connectors[0] &&
          connect(
            { connector: connectors[0] },
            { onSuccess: () => router.push("/profile") },
          )
        }
      >
        <Icon name="wallet" size={17} />
        {isPending ? "Connecting…" : "Connect wallet"}
      </button>
      {error && (
        <p className="wallet-error err">{error.message.split("\n")[0]}</p>
      )}
    </div>
  );
}
