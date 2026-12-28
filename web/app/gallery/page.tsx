"use client";

import { Featured } from "@/components/nft/Featured";
import { nativeEnabled } from "@/lib/nft/config";
import Link from "next/link";
import { useState } from "react";
import { useCollection } from "@/lib/nft/useCollection";
import { NftCard } from "@/components/nft/NftCard";

export default function Gallery() {
  const [offset, setOffset] = useState(0);
  const { items, featured, loading, error, nextOffset } = useCollection(offset);

  const [search, setSearch] = useState("");
  const [sale, setSale] = useState(false);
  const [sort, setSort] = useState("new");
  const term = search.trim().toLowerCase();
  const results = items.filter(
    (item) =>
      (!sale || item.price !== undefined) &&
      (item.name.toLowerCase().includes(term) ||
        ("#" + item.tokenId).includes(term)),
  );
  if (sort !== "new")
    results.sort((a, b) => {
      if (a.price === b.price) return 0;
      if (a.price === undefined) return 1;
      if (b.price === undefined) return -1;
      return (a.price < b.price ? -1 : 1) * (sort === "low" ? 1 : -1);
    });

  return (
    <>
      <header className="market-head">
        <span className="eyebrow">DIGITAL ART / BASE</span>
        <h1>Marketplace</h1>
        {nativeEnabled ? (
          <Link className="btn btn-buy" href="/mint">
            ＋ Mint an NFT
          </Link>
        ) : (
          <a className="btn btn-buy" href="#featured">
            Explore BasePaint ↓
          </a>
        )}
      </header>
      {featured ? (
        <Featured pieces={featured} />
      ) : (
        <>
          {nativeEnabled && (
            <div className="market-tools">
              <div>
                {["All pieces", "For sale"].map((name, i) => (
                  <button
                    key={name}
                    aria-pressed={sale === !!i}
                    onClick={() => setSale(!!i)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <input
                type="search"
                aria-label="Search this page by name or ID"
                placeholder="Search this page by name or ID"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                aria-label="Sort this page"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="new">Newest first</option>
                <option value="low">Price ↑</option>
                <option value="high">Price ↓</option>
              </select>
            </div>
          )}
          {!loading && !error && items.length > 0 && (
            <p role="status" className="mute small">
              Page {offset / 50 + 1} · Showing {results.length} of{" "}
              {items.length} pieces on this page
            </p>
          )}
          {!loading && !error && !!items.length && !results.length && (
            <div className="panel empty">
              <h2>No matches on this page</h2>
              <button
                className="text-link"
                onClick={() => {
                  setSearch("");
                  setSale(false);
                }}
              >
                Clear filters
              </button>
            </div>
          )}
          {loading && (
            <div className="gallery">
              {Array.from({ length: 8 }, (_, i) => (
                <div key={i} className="panel nft">
                  <div className="nft-art skel" />
                  <div className="nft-body">
                    <div
                      className="skel"
                      style={{ height: 15, width: "60%" }}
                    />
                    <div
                      className="skel"
                      style={{ height: 13, width: "40%" }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {error && <p className="err">{error}</p>}

          {!loading && !error && items.length === 0 && !offset && (
            <div className="panel empty">
              <h2>Nothing minted yet</h2>
              <p className="mute small" style={{ maxWidth: 340 }}>
                Be the first to mint a piece.
              </p>
              <a className="btn btn-buy" href="/mint">
                Mint one
              </a>
            </div>
          )}

          {results.length > 0 && (
            <div className="gallery">
              {results.map((it) => (
                <NftCard key={it.tokenId.toString()} item={it} />
              ))}
            </div>
          )}
          {(offset > 0 || nextOffset != null) && (
            <div className="feature-actions">
              <button
                className="btn btn-quiet"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - 50))}
              >
                Previous
              </button>
              <button
                className="btn btn-quiet"
                disabled={nextOffset == null}
                onClick={() => setOffset(nextOffset!)}
              >
                Next
              </button>
            </div>
          )}
          {nativeEnabled && (
            <p className="note">
              Confirmed mints and sales appear after the indexer catches up.
              Open an NFT for its current on-chain listing.
            </p>
          )}
        </>
      )}
    </>
  );
}
