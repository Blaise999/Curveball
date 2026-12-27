"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useIdentity } from "./auth/AccountProvider";
import { Wallet } from "./Wallet";
import { Icon } from "./social/Identity";
import { useSocial } from "./social/SocialProvider";
const primary = [
  ["/", "Discover", "board"],
  ["/gallery", "Marketplace", "nft"],
  ["/explore", "Explore people", "explore"],
  ["/messages", "Messages", "message"],
  ["/profile", "My profile", "user"],
];
const more = [
  ["/create", "Launch a token", "bolt"],
  ["/mint", "Mint an NFT", "plus"],
  ["/community", "Leaderboard", "trophy"],
  ["/earnings", "Earnings", "wallet"],
  ["/vault", "Fee vault", "lock"],
  ["/raffle", "Weekly raffle", "bolt"],
  ["/predictions", "Predictions", "explore"],
];
export function Nav() {
  const path = usePathname(),
    { session, signOut } = useSocial();
  const { state } = useIdentity();
  return (
    <>
      <aside className="sidebar">
        <Link href="/" className="wordmark">
          <img src="/icon.svg" alt="" width="36" />
          curveball
        </Link>
        <div className="sidebar-caption">BROWSE</div>
        <nav aria-label="Main navigation">
          {primary.map(([href, label, icon]) => (
            <Link
              href={href}
              key={href}
              className="navlink"
              data-on={
                path === href || (href === "/explore" && path.startsWith("/u/"))
              }
            >
              <Icon name={icon} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-caption">CREATE & EARN</div>
        <nav aria-label="Features">
          {more.map(([href, label, icon]) => (
            <Link
              href={href}
              key={href}
              className="navlink"
              data-on={path === href}
            >
              <Icon name={icon} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="base-label">
            <span />
            Built on Base
          </div>
          <p>
            Culture moves onchain.
            <br />
            Be part of what’s next.
          </p>
          <Link href="/settings" className="text-link">
            <Icon name="settings" size={16} />
            Profile settings
          </Link>
        </div>
      </aside>
      <header className="topbar">
        <div className="topbar-title">
          {primary.concat(more).find(([href]) => href === path)?.[1] ||
            "Your onchain world"}
          <span className="topbar-divider">/</span>
          <span className="mute">Curveball</span>
        </div>
        <Link href="/explore" className="topbar-search">
          <Icon name="search" size={17} />
          <span>Find your people</span>
        </Link>
        <Link className="icon-btn" href="/messages" aria-label="Messages">
          <Icon name="message" />
        </Link>
        {state?.authenticated ? (
          <button
            className="mini-btn"
            onClick={() =>
              signOut().catch(() => alert("Could not sign out. Please retry."))
            }
          >
            Sign out
          </button>
        ) : (
          <Link className="mini-btn" href="/welcome">
            Sign in
          </Link>
        )}
        <Wallet />
      </header>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {primary.map(([href, label, icon]) => (
          <Link key={href} href={href} data-on={path === href}>
            <Icon name={icon} />
            <span>
              {label === "Explore people"
                ? "Explore"
                : label === "Marketplace"
                  ? "Market"
                  : label === "My profile"
                    ? "Profile"
                    : label}
            </span>
          </Link>
        ))}
      </nav>
      <div className="mobile-create">
        <Link href="/create">Launch</Link>
        <Link href="/mint">Mint</Link>
        <Link href="/community">Leaderboard</Link>
        <Link href="/earnings">Earnings</Link>
        <Link href="/vault">Vault</Link>
        <Link href="/raffle">Raffle</Link>
        <Link href="/predictions">Predictions</Link>
      </div>
    </>
  );
}
