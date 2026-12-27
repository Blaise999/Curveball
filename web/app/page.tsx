"use client";

import { Icon } from "@/components/social/Identity";
import Link from "next/link";
import { useReadContract } from "wagmi";
import { Meter } from "@/components/Meter";
import { Tile, TileSkeleton, type TokenView } from "@/components/Tile";
import { lensAbi } from "@/lib/abi";
import { LENS, ZERO } from "@/lib/chain";
import { eth } from "@/lib/format";
import { GRADUATION_TARGET } from "@/lib/curve";
import { useLiveBoard } from "@/lib/live";

export default function Board() {
  const { data, isLoading, error, refetch } = useReadContract({
    address: LENS,
    abi: lensAbi,
    functionName: "page",
    args: [0n, 48n],
    query: { enabled: LENS !== ZERO },
  });

  const { pulse } = useLiveBoard(refetch);

  const all = (data ?? []) as readonly TokenView[];
  const live = all.filter((t) => !t.graduated);
  const leader = live.reduce<TokenView | null>(
    (best, t) => (!best || t.raisedWei > best.raisedWei ? t : best),
    null,
  );
  const rest = all.filter((t) => t.token !== leader?.token);

  return (
    <>
      <section className="home-hero">
        <div className="home-hero-copy">
          <span className="eyebrow">
            <span className="live-dot" />
            DISCOVER ON BASE
          </span>
          <h1>
            Catch the next
            <br />
            <em>curve.</em>
          </h1>
          <p>
            Explore new tokens and digital art.
            <br />
            Follow the creators behind each launch.
          </p>
          <div className="feature-actions">
            <Link href="/create" className="btn btn-buy">
              Launch a token <Icon name="arrow" size={18} />
            </Link>
            <Link href="/gallery" className="btn btn-quiet">
              Browse art
            </Link>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true" />
      </section>
      <div className="discovery-strips">
        <Link href="/gallery">
          <Icon name="nft" />
          <div>
            <strong>NFT marketplace</strong>
            <span>Browse work for sale</span>
          </div>
          <Icon name="arrow" />
        </Link>
        <Link href="/explore">
          <Icon name="user" />
          <div>
            <strong>Find your people</strong>
            <span>Creators, collectors & builders</span>
          </div>
          <Icon name="arrow" />
        </Link>
        <Link href="/profile">
          <Icon name="bolt" />
          <div>
            <strong>Build your identity</strong>
            <span>Your collection. Your story.</span>
          </div>
          <Icon name="arrow" />
        </Link>
      </div>
      <div className="section-title">
        <div>
          <span className="eyebrow">ON THE CURVE</span>
          <h2>The launch board</h2>
        </div>
        <Link className="text-link" href="/create">
          Create something <Icon name="plus" size={16} />
        </Link>
      </div>
      {LENS === ZERO && (
        <div className="panel empty">
          <Icon name="bolt" size={30} />
          <h2>Your next discovery is on its way.</h2>
          <p className="mute">
            Live launches will appear here once the launchpad is connected.
          </p>
          <Link href="/gallery" className="btn btn-quiet">
            Explore the community
          </Link>
        </div>
      )}
      {leader && <Headline token={leader} />}

      {LENS !== ZERO && isLoading && (
        <div className="board">
          {Array.from({ length: 6 }, (_, i) => (
            <TileSkeleton key={i} />
          ))}
        </div>
      )}

      {error && (
        <div className="panel empty">
          <h2>The board didn&apos;t load</h2>
          <p className="mute small" style={{ maxWidth: 380 }}>
            The RPC didn&apos;t answer. Check that NEXT_PUBLIC_LENS points at a
            deployed contract on the chain your wallet is on.
          </p>
        </div>
      )}

      {LENS !== ZERO && !isLoading && !error && all.length === 0 && (
        <div className="panel empty">
          <h2>Nothing on the board yet</h2>
          <p className="mute small" style={{ maxWidth: 360 }}>
            Launching costs gas and nothing else. No allocation, no presale, no
            head start over anyone who buys after you.
          </p>
          <Link href="/create" className="btn btn-buy">
            Launch the first one
          </Link>
        </div>
      )}

      {rest.length > 0 && (
        <div className="board">
          {rest.map((t) => (
            <Tile
              key={t.token}
              t={t}
              pulse={pulse?.toLowerCase() === t.token.toLowerCase()}
            />
          ))}
        </div>
      )}
    </>
  );
}

function Headline({ token }: { token: TokenView }) {
  const p = token.progressBps / 10_000;
  return (
    <Link href={`/token/${token.token}`}>
      <div className="panel headline" data-lit={p > 0.75 ? "volt" : "flame"}>
        <div className="headline-top">
          <h1>{token.symbol}</h1>
          <span className="mute" style={{ fontSize: 15 }}>
            {token.name}
          </span>
          <div className="headline-raise">
            <span className="num num-xl">{eth(token.raisedWei, 2)}</span>
            <span className="mute num num-md">
              / {eth(GRADUATION_TARGET, 0)} ETH
            </span>
          </div>
        </div>

        <Meter progress={p} size="lg" segments={32} animate />

        <p className="small mute" style={{ margin: 0 }}>
          {p > 0.9
            ? "One good buy from the bell."
            : `Closest to the bell. ${eth(GRADUATION_TARGET - token.raisedWei, 2)} ETH left to fill the curve.`}
        </p>
      </div>
    </Link>
  );
}
