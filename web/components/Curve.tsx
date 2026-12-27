"use client";

import { curveShape } from "@/lib/curve";

/**
 * The curve itself, with a marker where this token currently sits. Shown on the
 * trade page so the shape of what you're buying into is visible before you
 * commit — the steep right-hand side is the part people are surprised by.
 */
export function Curve({ sold }: { sold: number }) {
  const pts = curveShape(60);
  const max = pts[pts.length - 1].price;
  const W = 320;
  const H = 128;
  const PAD = 6;

  const x = (s: number) => PAD + s * (W - PAD * 2);
  const y = (p: number) => H - PAD - (p / max) * (H - PAD * 2);

  const line = pts.map((pt, i) => `${i ? "L" : "M"}${x(pt.sold).toFixed(1)} ${y(pt.price).toFixed(1)}`).join(" ");
  const fill = `${line} L${x(1).toFixed(1)} ${H - PAD} L${x(0).toFixed(1)} ${H - PAD} Z`;
  const nowX = x(Math.max(0, Math.min(1, sold)));

  return (
    <svg className="curve" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <path className="curve-fill" d={fill} />
      <path className="curve-line" d={line} vectorEffect="non-scaling-stroke" />
      <line className="curve-now" x1={nowX} y1={PAD} x2={nowX} y2={H - PAD} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
