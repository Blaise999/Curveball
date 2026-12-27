"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useWatchContractEvent } from "wagmi";
import { launchpadAbi } from "./abi";
import { LAUNCHPAD } from "./chain";

/**
 * Polling every 8s makes the board feel dead between ticks, and dropping the
 * interval just burns RPC quota. Watching logs instead means a buy anywhere
 * lands on everyone's screen in the block it happens.
 *
 * Refetches are coalesced: a busy token can emit several Bought events per
 * block, and one refetch per event would thrash both the RPC and the meter
 * animation.
 */
export function useLiveBoard(refetch: () => void) {
  const [pulse, setPulse] = useState<`0x${string}` | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const schedule = useCallback(() => {
    if (timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      refetch();
    }, 700);
  }, [refetch]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  useWatchContractEvent({
    address: LAUNCHPAD,
    abi: launchpadAbi,
    eventName: "Bought",
    onLogs(logs) {
      const last = logs[logs.length - 1];
      if (last?.args?.token) setPulse(last.args.token as `0x${string}`);
      schedule();
    },
  });

  useWatchContractEvent({
    address: LAUNCHPAD,
    abi: launchpadAbi,
    eventName: "TokenCreated",
    onLogs: schedule,
  });

  useWatchContractEvent({
    address: LAUNCHPAD,
    abi: launchpadAbi,
    eventName: "Graduated",
    onLogs: schedule,
  });

  // Clear the pulse so the same tile can flash again on the next buy.
  useEffect(() => {
    if (!pulse) return;
    const t = setTimeout(() => setPulse(null), 900);
    return () => clearTimeout(t);
  }, [pulse]);

  return { pulse };
}

/** Fires when a specific token graduates while someone is looking at it. */
export function useBellWatch(token: `0x${string}`, onRing: () => void) {
  useWatchContractEvent({
    address: LAUNCHPAD,
    abi: launchpadAbi,
    eventName: "Graduated",
    onLogs(logs) {
      if (logs.some((l) => (l.args?.token as string)?.toLowerCase() === token.toLowerCase())) {
        onRing();
      }
    },
  });
}
