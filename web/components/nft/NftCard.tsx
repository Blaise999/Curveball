"use client";

import Link from "next/link";
import { eth } from "@/lib/format";
import type { Item } from "@/lib/nft/useCollection";

export function NftCard({ item }: { item: Item }) {
  const listed = item.price !== undefined;
  return (
    <Link href={`/nft/${item.tokenId}`}>
      <article className="panel nft">
        {listed && <span className="sale-tag">For sale</span>}
        {item.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <>
            <img
              className="nft-art"
              src={item.image}
              alt={item.name}
              loading="lazy"
              onError={(e) => {
                e.currentTarget.style.display = "none";
                if (e.currentTarget.nextElementSibling instanceof HTMLElement)
                  e.currentTarget.nextElementSibling.hidden = false;
              }}
            />
            <div hidden className="nft-art missing-art">
              Preview unavailable
            </div>
          </>
        ) : (
          <div className="nft-art missing-art">Preview unavailable</div>
        )}
        <div className="nft-body">
          <div className="nft-title">
            <h3>{item.name}</h3>
            <span className="faint small">#{item.tokenId.toString()}</span>
          </div>
          {listed ? (
            <div className="nft-price">
              <span className="num num-md">{eth(item.price!, 4)}</span>
              <span className="mute small">ETH</span>
            </div>
          ) : (
            <div className="nft-status">
              <span className="dot" data-off="true" />
              Not for sale
            </div>
          )}
        </div>
      </article>
    </Link>
  );
}
