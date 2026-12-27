"use client";

import Link from "next/link";
import { Meter } from "./Meter";
import { eth, short } from "@/lib/format";

export type TokenView = {
  token: `0x${string}`;
  name: string;
  symbol: string;
  metadataURI: string;
  creator: `0x${string}`;
  raisedWei: bigint;
  tokensSold: bigint;
  priceWei: bigint;
  marketCapWei: bigint;
  progressBps: number;
  graduated: boolean;
};

export function Tile({ t, pulse = false }: { t: TokenView; pulse?: boolean }) {
  const p = t.progressBps / 10_000;
  return (
    <Link href={`/token/${t.token}`}>
      <article
        className="panel tile"
        data-lit={t.graduated ? "volt" : undefined}
        data-pulse={pulse}
      >
        <div className="tile-head">
          {t.metadataURI ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="tile-art" src={t.metadataURI} alt="" loading="lazy" />
          ) : (
            <div className="tile-art" />
          )}
          <div className="tile-name">
            <h3>{t.symbol}</h3>
            <p className="small mute" style={{ margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {t.name}
            </p>
            <p className="small faint" style={{ margin: "2px 0 0" }}>
              by {short(t.creator)}
            </p>
          </div>
          {t.graduated && <span className="tag">Rung</span>}
        </div>

        <Meter progress={p} rung={t.graduated} segments={20} />

        <div className="tile-foot">
          <span className="mute">{t.graduated ? "On Uniswap" : "Raised"}</span>
          <span className="num num-md">{eth(t.raisedWei, 2)} ETH</span>
        </div>
      </article>
    </Link>
  );
}

export function TileSkeleton() {
  return (
    <div className="panel tile">
      <div className="tile-head">
        <div className="tile-art skel" />
        <div className="tile-name" style={{ flex: 1, display: "grid", gap: 6 }}>
          <div className="skel" style={{ height: 15, width: "44%" }} />
          <div className="skel" style={{ height: 12, width: "72%" }} />
        </div>
      </div>
      <div className="skel" style={{ height: 16 }} />
      <div className="skel" style={{ height: 14, width: "52%" }} />
    </div>
  );
}
