"use client";

import { useEffect, useState } from "react";

/**
 * The meter is the whole interface in one object: a token is a bar racing a
 * bell. Segments rather than a smooth bar because a segmented meter reads as a
 * quantity at a glance on a phone, and because it gives the last stretch before
 * graduation somewhere to change colour.
 */
export function Meter({
  progress,
  size = "sm",
  segments = 24,
  rung = false,
  animate = false,
}: {
  progress: number; // 0..1
  size?: "sm" | "lg";
  segments?: number;
  rung?: boolean;
  animate?: boolean;
}) {
  const [mounted, setMounted] = useState(!animate);
  useEffect(() => {
    if (animate) setMounted(true);
  }, [animate]);

  const p = Math.max(0, Math.min(1, progress));
  const lit = rung ? segments : Math.round(p * segments);
  const hotFrom = Math.ceil(segments * 0.75);

  return (
    <div
      className={`meter meter-${size}`}
      data-animate={animate && mounted ? "true" : "false"}
      role="progressbar"
      aria-valuenow={Math.round(p * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={rung ? "Graduated" : `${Math.round(p * 100)}% to graduation`}
    >
      {Array.from({ length: segments }, (_, i) => (
        <span
          key={i}
          className="seg"
          style={{ ["--i" as string]: i }}
          data-on={mounted && i < lit ? "true" : "false"}
          data-hot={i >= hotFrom ? "true" : "false"}
          data-rung={rung ? "true" : "false"}
        />
      ))}
    </div>
  );
}
