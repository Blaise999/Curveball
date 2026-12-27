"use client";

import { useEffect, useState } from "react";
import { isAddress, getAddress } from "viem";
import { useAccount } from "wagmi";
import { ZERO } from "./chain";

const KEY = "curveball.ref";
const TTL_DAYS = 30;

type Stored = { ref: `0x${string}`; at: number };

/**
 * Attribution is decided on-chain by whoever is passed as `referrer` on the
 * user's first trade — after that the contract ignores the argument forever.
 * So this only has to survive from the moment someone clicks a link to the
 * moment they sign their first transaction, which is usually minutes but can be
 * days if they leave to fund a wallet. Hence localStorage with a 30-day window
 * rather than a session value.
 */
export function useReferral(): `0x${string}` {
  const { address } = useAccount();
  const [ref, setRef] = useState<`0x${string}`>(ZERO);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const param = new URLSearchParams(window.location.search).get("ref");
    if (param && isAddress(param)) {
      const checksummed = getAddress(param);
      const stored: Stored = { ref: checksummed, at: Date.now() };
      try {
        // First link wins, matching the contract: referrerOf is sticky, so
        // overwriting here would only produce a mismatch between what the UI
        // shows and what actually gets recorded.
        if (!read()) window.localStorage.setItem(KEY, JSON.stringify(stored));
      } catch {
        // private mode, quota, whatever — attribution is a nice-to-have
      }
      // Clean the URL so the link doesn't get reshared with someone else's code
      const url = new URL(window.location.href);
      url.searchParams.delete("ref");
      window.history.replaceState({}, "", url.toString());
    }

    const found = read();
    if (found) setRef(found);
  }, []);

  // Never attribute someone to themselves; the contract rejects it anyway, but
  // showing "you referred you" in the UI would be nonsense.
  if (address && ref.toLowerCase() === address.toLowerCase()) return ZERO;
  return ref;
}

function read(): `0x${string}` | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Stored;
    const age = (Date.now() - parsed.at) / 86_400_000;
    if (age > TTL_DAYS || !isAddress(parsed.ref)) {
      window.localStorage.removeItem(KEY);
      return null;
    }
    return parsed.ref;
  } catch {
    return null;
  }
}
