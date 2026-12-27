"use client";

import { useEffect, useState } from "react";

/**
 * The only celebration in the app, and it fires on a fact rather than on a
 * feeling: the curve filled, liquidity is on Uniswap, the LP is burned. It does
 * not fire on a buy. Congratulating someone for entering a position is how you
 * end up arguing about whether the interface induced the trade.
 *
 * Dismisses itself. Nothing is behind it that the person needs to click through.
 */
export function Bell({ symbol, onClose }: { symbol: string; onClose: () => void }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const a = setTimeout(() => setLeaving(true), 4200);
    const b = setTimeout(onClose, 4900);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [onClose]);

  return (
    <div
      className="bell"
      data-leaving={leaving}
      role="status"
      aria-live="polite"
      onClick={onClose}
    >
      <div className="bell-body">
        <svg viewBox="0 0 48 48" width="42" height="42" aria-hidden="true" className="bell-icon">
          <path
            d="M24 6c-1.3 0-2.4 1-2.4 2.3v1.4C15.9 10.9 12 15.9 12 21.8v8.4l-3 4.2v2.1h30v-2.1l-3-4.2v-8.4c0-5.9-3.9-10.9-9.6-12.1V8.3C26.4 7 25.3 6 24 6z"
            fill="currentColor"
          />
          <path d="M19.5 39.4a4.7 4.7 0 0 0 9 0z" fill="currentColor" />
        </svg>
        <div>
          <h2 style={{ marginBottom: 2 }}>{symbol} rang the bell</h2>
          <p className="small" style={{ margin: 0, opacity: 0.78 }}>
            Curve filled. Liquidity is live on Uniswap and the LP is burned.
          </p>
        </div>
      </div>
    </div>
  );
}
