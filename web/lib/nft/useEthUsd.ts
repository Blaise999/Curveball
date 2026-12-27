"use client";

import { useEffect, useState } from "react";

/**
 * ETH/USD for showing fiat next to on-chain prices. Two sources so a single
 * provider hiccup doesn't blank the number. Purely display — never used to
 * compute what anyone is actually charged, which is always the on-chain wei.
 */
export function useEthUsd(): number | null {
  const [price, setPrice] = useState<number | null>(null);

  useEffect(() => {
    let live = true;

    async function load() {
      try {
        const r = await fetch(
          "https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd"
        );
        const d = await r.json();
        if (live && d?.ethereum?.usd) {
          setPrice(d.ethereum.usd);
          return;
        }
      } catch {
        /* fall through */
      }
      try {
        const r = await fetch("https://min-api.cryptocompare.com/data/price?fsym=ETH&tsyms=USD");
        const d = await r.json();
        if (live && d?.USD) setPrice(d.USD);
      } catch {
        /* leave null; UI just hides the USD line */
      }
    }

    load();
    const t = setInterval(load, 120_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);

  return price;
}
