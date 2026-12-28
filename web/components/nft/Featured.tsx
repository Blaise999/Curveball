"use client";
import { useRef, useState } from "react";
import { artURL, basePaintContract, type Edition } from "@/lib/nft/basepaint";
import { Icon } from "@/components/social/Identity";
function Artwork({ piece }: { piece: Edition }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <a
      className="nft-art missing-art"
      href={`https://basepaint.xyz/mint/${piece.day}`}
    >
      View on BasePaint
    </a>
  ) : (
    <img
      alt={piece.title}
      className="nft-art"
      loading="lazy"
      src={artURL(piece.day)}
      onError={() => setFailed(true)}
    />
  );
}
export function Featured({ pieces }: { pieces: Edition[] }) {
  const [search, setSearch] = useState(""),
    [order, setOrder] = useState("new"),
    [current, select] = useState<Edition>();
  const dialog = useRef<HTMLDialogElement>(null);
  const list = pieces
    .filter((p) =>
      (p.title + " #" + p.day)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) =>
      order === "new"
        ? b.day - a.day
        : order === "old"
          ? a.day - b.day
          : b.artists - a.artists,
    );
  return (
    <section id="featured">
      <div className="market-tools">
        <h2 style={{ marginRight: "auto" }}>
          BasePaint <span className="mute small"> · {list.length} works</span>
        </h2>
        <input
          type="search"
          placeholder="Search by title or day"
          aria-label="Search BasePaint"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Sort BasePaint"
          value={order}
          onChange={(e) => setOrder(e.target.value)}
        >
          <option value="new">Newest first</option>
          <option value="old">Oldest first</option>
          <option value="artists">Most artists</option>
        </select>
      </div>
      <p className="mute small">
        Collaborative pixel art on Base. Open a piece to see its edition details
        and check listings on OpenSea.
      </p>
      {!list.length && (
        <div className="panel empty">
          <h2>No matching artwork</h2>
          <button className="text-link" onClick={() => setSearch("")}>
            Clear search
          </button>
        </div>
      )}
      <div className="gallery editions">
        {list.map((p) => (
          <article className="panel nft" key={p.day}>
            <Artwork piece={p} />
            <button
              className="nft-body"
              onClick={() => {
                select(p);
                dialog.current?.showModal();
              }}
            >
              <span>
                DAY {p.day} <Icon name="arrow" size={16} />
              </span>
              <strong>{p.title}</strong>
              <small>
                {p.artists} artists · {p.editions.toLocaleString("en-US")}{" "}
                editions
              </small>
            </button>
          </article>
        ))}
      </div>
      <dialog
        className="art-dialog"
        aria-labelledby="piece-name"
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        {current && (
          <div>
            <button
              className="dismiss"
              aria-label="Close artwork"
              onClick={() => dialog.current?.close()}
            >
              ×
            </button>
            <Artwork key={current.day} piece={current} />
            <div className="piece-info">
              <span className="eyebrow">BASEPAINT / DAY {current.day}</span>
              <h2 id="piece-name">{current.title}</h2>
              <p>
                {current.artists} artists ·{" "}
                {current.editions.toLocaleString("en-US")} editions
              </p>
              <div className="feature-actions">
                <a
                  className="btn btn-buy"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={`https://opensea.io/assets/base/${basePaintContract}/${current.day}`}
                >
                  View on OpenSea <Icon name="arrow" size={16} />
                </a>
                <a
                  className="text-link"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={`https://basepaint.xyz/mint/${current.day}`}
                >
                  BasePaint
                </a>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
