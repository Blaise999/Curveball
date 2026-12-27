import type { CSSProperties } from "react";
export const coverNames = [
  "Acid orbit",
  "Purple haze",
  "Electric tide",
  "Solar flare",
  "Rose quartz",
  "Midnight mint",
];
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}
export function Avatar({
  seed,
  url = "",
  size = 64,
}: {
  seed: string;
  url?: string;
  size?: number;
}) {
  const h = hash(seed),
    hue = h % 360;
  return (
    <div
      className="avatar"
      style={
        { width: size, height: size, "--avatar-hue": hue } as CSSProperties
      }
    >
      {url ? (
        <img src={url} alt="Profile avatar" referrerPolicy="no-referrer" />
      ) : (
        <svg
          viewBox="0 0 100 100"
          role="img"
          aria-label="Generated profile avatar"
        >
          <rect width="100" height="100" fill={`hsl(${hue},45%,16%)`} />
          <circle cx="80" cy="18" r="43" fill={`hsl(${hue},65%,36%)`} />
          <path
            d="M8 100 Q8 62 50 62 Q92 62 92 100"
            fill={`hsl(${(hue + 40) % 360},75%,65%)`}
          />
          <rect
            x="24"
            y="23"
            width="52"
            height="50"
            rx={h % 2 ? 24 : 15}
            fill={`hsl(${hue},65%,80%)`}
          />
          <rect x="22" y="35" width="56" height="22" rx="9" fill="#171920" />
          <rect
            x="30"
            y="41"
            width={h % 2 ? 10 : 15}
            height="8"
            rx="3"
            fill="#d6ff62"
          />
          <rect
            x="56"
            y="41"
            width={h % 2 ? 14 : 10}
            height="8"
            rx="3"
            fill="#d6ff62"
          />
          <path
            d="M43 63h14"
            stroke="#171920"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d={h % 3 === 0 ? "M50 22V12m-5 0h10" : "M24 28l-9-9m61 9 9-9"}
            stroke={`hsl(${hue},75%,75%)`}
            strokeWidth="6"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
}
export function Cover({
  variant = 0,
  children,
  className = "",
}: {
  variant?: number;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`identity-cover cover-${variant} ${className}`}>
      <div className="cover-grid" />
      <div className="orb orb-one" />
      <div className="orb orb-two" />
      <div className="orbit-ring" />
      <div className="cover-caption">
        <span>CURVEBALL / DIGITAL IDENTITY</span>
        <span>ONCHAIN. IN CULTURE.</span>
      </div>
      {children}
    </div>
  );
}
export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    board: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="2" />
        <rect x="14" y="3" width="7" height="7" rx="2" />
        <rect x="3" y="14" width="7" height="7" rx="2" />
        <rect x="14" y="14" width="7" height="7" rx="2" />
      </>
    ),
    explore: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m16 8-3 5-5 3 3-5z" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
      </>
    ),
    message: (
      <>
        <path d="M21 11a9 9 0 0 1-9 9H3l2-5a9 9 0 1 1 16-4Z" />
        <path d="M8 10h8m-8 4h5" />
      </>
    ),
    nft: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="4" />
        <circle cx="8" cy="8" r="1" />
        <path d="m3 17 6-6 4 4 3-3 5 5" />
      </>
    ),
    bolt: <path d="m13 2-9 12h7l-1 8 10-13h-8z" />,
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
    plus: <path d="M12 5v14M5 12h14" />,
    lock: (
      <>
        <rect x="5" y="10" width="14" height="11" rx="3" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" />
      </>
    ),
    search: (
      <>
        <circle cx="10" cy="10" r="6" />
        <path d="m15 15 6 6" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    trophy: (
      <>
        <path d="M7 3h10v6a5 5 0 0 1-10 0zm5 11v7m-5 0h10M7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="m9 3 1-1h4l1 3 3 1 3-1 2 4-2 3 1 3-2 4-3-1-3 2-4-1-1-3-3-1-2-4 2-3z" />
      </>
    ),
    wallet: (
      <>
        <rect x="3" y="5" width="18" height="15" rx="3" />
        <path d="M3 7V4l14-2v3m4 6h-6v5h6" />
      </>
    ),
    close: <path d="m6 6 12 12M6 18 18 6" />,
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.bolt}
    </svg>
  );
}
