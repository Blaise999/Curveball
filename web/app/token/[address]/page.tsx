"use client";

import { use, useState } from "react";
import { useBlockNumber, useReadContract } from "wagmi";
import { Meter } from "@/components/Meter";
import { Curve } from "@/components/Curve";
import { TradePanel } from "@/components/TradePanel";
import { launchpadAbi, lensAbi } from "@/lib/abi";
import { LAUNCHPAD, LENS } from "@/lib/chain";
import { eth, short } from "@/lib/format";
import { CURVE_SUPPLY, GRADUATION_TARGET, SNIPE_WINDOW_BLOCKS } from "@/lib/curve";
import { Bell } from "@/components/Bell";
import { useBellWatch } from "@/lib/live";
import type { TokenView } from "@/components/Tile";

export default function TokenPage({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const { address } = use(params);
  const token = address as `0x${string}`;

  const { data: view, refetch: refetchView } = useReadContract({
    address: LENS,
    abi: lensAbi,
    functionName: "view_",
    args: [token],
  });

  const { data: raw, refetch: refetchRaw } = useReadContract({
    address: LAUNCHPAD,
    abi: launchpadAbi,
    functionName: "tokens",
    args: [token],
  });

  const { data: block } = useBlockNumber({ watch: true });
  const [rang, setRang] = useState(false);

  useBellWatch(token, () => {
    setRang(true);
    refetchView();
    refetchRaw();
  });

  if (!view || !raw) {
    return (
      <div className="panel" style={{ padding: 22, display: "grid", gap: 12 }}>
        <div className="skel" style={{ height: 34, width: "38%" }} />
        <div className="skel" style={{ height: 46 }} />
      </div>
    );
  }

  const v = view as TokenView;
  const [virtualEth, virtualTokens, realEth, tokensSold, creator, createdAtBlock, graduated] =
    raw as readonly [bigint, bigint, bigint, bigint, `0x${string}`, bigint, boolean];

  const reserves = { virtualEth, virtualTokens, realEth, tokensSold };
  const p = v.progressBps / 10_000;
  const sold = Number((tokensSold * 10_000n) / CURVE_SUPPLY) / 10_000;
  const inSnipeWindow = !!block && block < createdAtBlock + SNIPE_WINDOW_BLOCKS;

  const refresh = () => {
    refetchView();
    refetchRaw();
  };

  return (
    <div className="split">
      {rang && <Bell symbol={v.symbol} onClose={() => setRang(false)} />}
      <div className="stack">
        <div className="panel" style={{ padding: 22, display: "grid", gap: 16 }}>
          <div className="headline-top">
            <h1>{v.symbol}</h1>
            <span className="mute" style={{ fontSize: 15 }}>{v.name}</span>
            {graduated && <span className="tag">Rung</span>}
            <div className="headline-raise">
              <span className="num num-lg">{eth(realEth, 3)}</span>
              <span className="mute num num-md">/ {eth(GRADUATION_TARGET, 0)} ETH</span>
            </div>
          </div>

          <Meter progress={p} size="lg" segments={32} rung={graduated} animate />

          <div className="rows" style={{ marginBottom: 0 }}>
            <div className="row">
              <span className="mute">Launched by</span>
              <b>{short(creator)}</b>
            </div>
            <div className="row">
              <span className="mute">Sold on the curve</span>
              <b>{(sold * 100).toFixed(1)}% of 800m</b>
            </div>
            <div className="row">
              <span className="mute">Contract</span>
              <b>{short(token)}</b>
            </div>
          </div>
        </div>

        <div className="panel" style={{ padding: 22 }}>
          <h2 style={{ marginBottom: 4 }}>Where this sits on the curve</h2>
          <p className="small mute" style={{ margin: "0 0 14px" }}>
            Price is set by a formula, not an order book. The dotted line is now.
          </p>
          <Curve sold={sold} />
        </div>

        <div className="panel" style={{ padding: 22 }}>
          <h2 style={{ marginBottom: 10 }}>What happens at 3 ETH</h2>
          <p className="small mute" style={{ margin: 0, maxWidth: "64ch" }}>
            Trading here closes. The collected ETH is paired with the remaining
            200m tokens on Uniswap, and the LP position is sent to a burn
            address — meaning nobody, including us, can withdraw that starting
            liquidity. Holders can still sell into the pool, so this is not a
            price floor.
          </p>
        </div>
      </div>

      <TradePanel
        token={token}
        reserves={reserves}
        graduated={graduated}
        inSnipeWindow={inSnipeWindow}
        onDone={refresh}
      />
    </div>
  );
}
