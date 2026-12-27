"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useBalance } from "wagmi";
import { formatEther } from "viem";
import { useSocial } from "./SocialProvider";
import { Avatar, Cover, Icon } from "./Identity";
import { socialApi } from "@/lib/social/client";
import { chain } from "@/lib/chain";
import type { Member, Relation } from "@/lib/social/types";
import { useCollection } from "@/lib/nft/useCollection";
import { NftCard } from "@/components/nft/NftCard";
type ProfileData = {
  profile: Member;
  relation: Relation;
  canMessage: boolean;
  stats: null | {
    tier: string;
    volumeWei: string;
    trades: number;
    mints: number;
    launches: number;
    currentStreak: number;
    badges: string[];
  };
  activity: { name: string; ts: number; tx: string; contract: string }[];
  facets: null | {
    launched: { address: string; name: string; symbol: string; tx: string }[];
    traded: string[];
    referrals: number;
    feeEarnedWei: string;
    feeClaimedWei: string;
    predictions: number;
    raffleWins: number;
  };
  indexed: boolean;
  showActivity: boolean;
  showCollection: boolean;
};
export function ProfileView({
  username,
  owner = false,
}: {
  username: string;
  owner?: boolean;
}) {
  const params = useSearchParams(),
    { session } = useSocial(),
    qc = useQueryClient();
  const publicView = params.get("view") === "public";
  const query = useQuery({
    queryKey: ["social-profile", username, session.address, publicView],
    queryFn: () =>
      socialApi<ProfileData>(
        `profile/${encodeURIComponent(username)}${publicView ? "?view=public" : ""}`,
      ),
    retry: false,
    refetchInterval: false,
  });
  const data = query.data;
  const [tab, setTab] = useState("overview"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [copied, setCopied] = useState(false);
  async function connect(action: string) {
    if (!data) return;
    setBusy(true);
    setError("");
    try {
      await socialApi("connection", { peer: data.profile.address, action });
      await qc.invalidateQueries({ queryKey: ["social-profile"] });
      await qc.invalidateQueries({ queryKey: ["social-connections"] });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return (
      <div className="panel empty">
        <h2>
          {query.isLoading
            ? "Finding your corner of the universe…"
            : "Profile unavailable"}
        </h2>
        {query.error && <p className="mute">{query.error.message}</p>}
        <Link href="/explore" className="text-link">
          Explore the community <Icon name="arrow" />
        </Link>
      </div>
    );
  const { profile: p, stats } = data,
    self = session.address === p.address && !publicView;
  return (
    <>
      <div className="profile-breadcrumb">
        <Link href="/explore">Community</Link>
        <span>/</span>
        <span>@{p.username}</span>
        <span className="pill">
          <span className="live-dot" />
          {owner && !publicView ? "YOUR PROFILE" : "PUBLIC PROFILE"}
        </span>
      </div>
      <section className="panel profile-hero">
        <Cover variant={p.cover} className="profile-cover" />
        <div className="profile-identity">
          <Avatar seed={p.avatarSeed} url={p.avatarUrl} size={112} />
          <div className="profile-top-actions">
            {self ? (
              <>
                <Link className="btn btn-quiet" href="/settings">
                  <Icon name="settings" size={16} />
                  Edit profile
                </Link>
                <button
                  className="btn btn-buy"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        `${location.origin}/u/${p.username}`,
                      );
                      setCopied(true);
                    } catch {
                      setError("Copy this profile URL from your browser.");
                    }
                  }}
                >
                  {copied ? "Link copied" : "Share profile"}
                  <Icon name="arrow" size={16} />
                </button>
              </>
            ) : !session.profile || publicView ? (
              <Link href="/profile" className="btn btn-buy">
                Sign in to connect <Icon name="plus" size={16} />
              </Link>
            ) : (
              <>
                {data.relation === "incoming" ? (
                  <>
                    <button
                      className="btn btn-buy"
                      disabled={busy}
                      onClick={() => connect("accept")}
                    >
                      Accept request
                    </button>
                    <button
                      className="btn btn-quiet"
                      disabled={busy}
                      onClick={() => connect("remove")}
                    >
                      Decline
                    </button>
                  </>
                ) : (
                  <button
                    className={
                      data.relation === "connected"
                        ? "btn btn-quiet"
                        : "btn btn-buy"
                    }
                    disabled={busy || data.relation === "unavailable"}
                    onClick={() =>
                      connect(
                        data.relation === "none"
                          ? "request"
                          : data.relation === "blocked"
                            ? "unblock"
                            : "remove",
                      )
                    }
                  >
                    <Icon
                      name={data.relation === "connected" ? "check" : "plus"}
                      size={16}
                    />
                    {data.relation === "connected"
                      ? "Connected · remove"
                      : data.relation === "outgoing"
                        ? "Requested · cancel"
                        : data.relation === "blocked"
                          ? "Unblock"
                          : "Connect"}
                  </button>
                )}
                {data.canMessage && (
                  <Link
                    className="btn btn-quiet"
                    href={`/messages?peer=${p.address}&name=${encodeURIComponent(p.username)}`}
                  >
                    <Icon name="message" size={17} />
                    Message
                  </Link>
                )}
              </>
            )}
          </div>
          <div className="identity-title">
            <h1>{p.displayName}</h1>
            <span className="pill accent-pill">{p.role}</span>
            {stats && <span className="pill tier-pill">✦ {stats.tier}</span>}
          </div>
          <p className="handle">
            @{p.username}
            <span>·</span>
            {`${p.address.slice(0, 6)}…${p.address.slice(-4)}`}
          </p>
          <p className="profile-bio">
            {p.bio || "A new chapter onchain. More to come."}
          </p>
          <div className="profile-meta">
            {self && (
              <Link className="text-link" href={`/u/${p.username}?view=public`}>
                View as public visitor ↗
              </Link>
            )}
            <span>
              <Icon name="explore" size={15} />
              {chain.name}
            </span>
            <span>
              <Icon name="user" size={15} />
              {p.connections} connections
            </span>
            {p.website && (
              <a href={p.website} target="_blank" rel="noopener noreferrer">
                {new URL(p.website).hostname} ↗
              </a>
            )}
            <span>
              Joined{" "}
              {new Date(p.createdAt).toLocaleDateString("en-US", {
                month: "short",
                year: "numeric",
              })}
            </span>
          </div>
        </div>
        {stats && (
          <div className="profile-stats">
            {[
              [
                "Volume traded",
                stats
                  ? `${Number(formatEther(BigInt(stats.volumeWei))).toFixed(3)} ETH`
                  : "—",
              ],
              ["Trades", stats?.trades ?? "—"],
              ["NFTs minted", stats?.mints ?? "—"],
              ["Tokens launched", stats?.launches ?? "—"],
            ].map(([label, value]) => (
              <div key={label}>
                <strong>{value}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
        )}
      </section>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="profile-layout">
        <div>
          <div
            className="profile-tabs"
            role="tablist"
            aria-label="Profile sections"
          >
            {[
              ["overview", "Overview"],
              ["collected", "Collected"],
              ["created", "Created"],
              ["tokens", "Tokens"],
              ["rewards", "Rewards"],
              ["activity", "Activity"],
              ["about", "About"],
            ].map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "overview" ? (
            <div className="panel form profile-overview">
              <h2>{self ? "Your portfolio" : "Portfolio"}</h2>
              <div className="profile-facet-grid">
                {data.showCollection && (
                  <>
                    <button onClick={() => setTab("collected")}>
                      <Icon name="nft" />
                      <strong>
                        Collection <Icon name="arrow" size={15} />
                      </strong>
                      <span>NFTs held</span>
                    </button>
                    <button onClick={() => setTab("created")}>
                      <Icon name="plus" />
                      <strong>
                        Creations <Icon name="arrow" size={15} />
                      </strong>
                      <span>NFTs minted</span>
                    </button>
                  </>
                )}
                {data.showActivity && (
                  <>
                    <button onClick={() => setTab("tokens")}>
                      <Icon name="bolt" />
                      <strong>
                        Tokens <Icon name="arrow" size={15} />
                      </strong>
                      <span>Launches and trades</span>
                    </button>
                    <button onClick={() => setTab("rewards")}>
                      <Icon name="trophy" />
                      <strong>
                        Rewards <Icon name="arrow" size={15} />
                      </strong>
                      <span>Referrals and fees</span>
                    </button>
                  </>
                )}
              </div>
              {self && (
                <div className="feature-actions">
                  <Link href="/mint" className="text-link">
                    Mint an NFT ↗
                  </Link>
                  <Link href="/create" className="text-link">
                    Launch a token ↗
                  </Link>
                </div>
              )}
              {!data.showCollection && (
                <p className="mute small">This collection is private.</p>
              )}
              {!data.showActivity && (
                <p className="mute small">
                  This member keeps trading and reward activity private.
                </p>
              )}
              {stats && (
                <p className="mute small">
                  ✦ {stats.tier} tier · {stats.currentStreak}-day streak ·{" "}
                  {stats.badges.length} achievements
                </p>
              )}
            </div>
          ) : tab === "tokens" ? (
            <div className="panel form">
              <h2>Token universe</h2>
              {!data.showActivity ? (
                <p className="mute">
                  Token activity isn’t displayed on this profile.
                </p>
              ) : (
                <>
                  <h3>Launched</h3>
                  {data.facets?.launched.length ? (
                    data.facets.launched.map((t) => (
                      <Link
                        className="activity-item"
                        key={t.address}
                        href={`/token/${t.address}`}
                      >
                        <strong>
                          {t.name} ({t.symbol})
                        </strong>
                        <span>View ↗</span>
                      </Link>
                    ))
                  ) : (
                    <p className="mute">No indexed launches yet.</p>
                  )}
                  <h3>Traded</h3>
                  {data.facets?.traded.length ? (
                    data.facets.traded.map((address) => (
                      <Link
                        className="activity-item"
                        key={address}
                        href={`/token/${address}`}
                      >
                        <span className="address-text">{address}</span>
                        <span>View ↗</span>
                      </Link>
                    ))
                  ) : (
                    <p className="mute">No indexed trades yet.</p>
                  )}
                </>
              )}
            </div>
          ) : tab === "rewards" ? (
            <div className="panel form">
              <h2>Rewards & participation</h2>
              {!data.showActivity ? (
                <p className="mute">
                  Reward activity isn’t displayed on this profile.
                </p>
              ) : (
                <div className="profile-facet-grid">
                  <div>
                    <strong>{data.facets?.referrals ?? 0}</strong>
                    <span>Referred traders</span>
                  </div>
                  <div>
                    <strong>
                      {data.facets
                        ? Number(
                            formatEther(BigInt(data.facets.feeEarnedWei)),
                          ).toFixed(4)
                        : "—"}{" "}
                      ETH
                    </strong>
                    <span>Referral fees accrued</span>
                  </div>
                  <div>
                    <strong>{data.facets?.predictions ?? 0}</strong>
                    <span>Predictions entered</span>
                  </div>
                  <div>
                    <strong>{data.facets?.raffleWins ?? 0}</strong>
                    <span>Raffle wins</span>
                  </div>
                </div>
              )}
              {self && (
                <div className="feature-actions">
                  <Link href="/earnings" className="text-link">
                    Claimable earnings ↗
                  </Link>
                  <Link href="/vault" className="text-link">
                    Fee vault ↗
                  </Link>
                  <Link href="/raffle" className="text-link">
                    Raffle ↗
                  </Link>
                </div>
              )}
            </div>
          ) : tab === "collected" || tab === "created" ? (
            data.showCollection ? (
              <RealCollection key={tab} username={p.username} mode={tab} />
            ) : (
              <div className="panel empty">
                <Icon name="lock" />
                <h3>This collection isn’t displayed.</h3>
                <p className="mute">
                  This member has chosen to keep it off their profile.
                </p>
              </div>
            )
          ) : tab === "activity" ? (
            <div className="panel form">
              <h2>Onchain moments</h2>
              {!data.showActivity ? (
                <p className="mute">
                  Activity isn’t displayed on this profile.
                </p>
              ) : data.activity.length ? (
                data.activity.map((e, i) => (
                  <a
                    className="activity-item"
                    key={`${e.tx}-${i}`}
                    href={`${chain.blockExplorers.default.url}/tx/${e.tx}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <div className="activity-icon">
                      <Icon name={e.contract === "NFT" ? "nft" : "bolt"} />
                    </div>
                    <div>
                      <strong>
                        {e.name.replace(/([a-z])([A-Z])/g, "$1 $2")}
                      </strong>
                      <p>{new Date(Number(e.ts) * 1000).toLocaleString()}</p>
                    </div>
                    <span>↗</span>
                  </a>
                ))
              ) : (
                <div className="empty">
                  <Icon name="bolt" size={28} />
                  <h3>
                    {data.indexed
                      ? "Your next move belongs here."
                      : "Activity is catching up."}
                  </h3>
                  <p className="mute">
                    Confirmed mints, trades and launches appear here.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="panel form">
              <h2>Behind the wallet</h2>
              <p>{p.bio || "This member hasn’t added a bio yet."}</p>
              <dl className="about-list">
                <dt>Community</dt>
                <dd>{p.role}</dd>
                <dt>Network</dt>
                <dd>{chain.name}</dd>
                <dt>Wallet</dt>
                <dd className="address-text">{p.address}</dd>
              </dl>
              {!self && !publicView && session.profile && (
                <button
                  className="text-link danger"
                  disabled={busy}
                  onClick={() => connect("block")}
                >
                  Block this member
                </button>
              )}
              <p className="note">
                A signed wallet proves control of an address, not a person’s
                real-world identity. Public profiles are visible by direct link.
              </p>
            </div>
          )}
        </div>
        <aside className="stack profile-sidebar">
          {owner && self && !publicView && (
            <PrivateSummary address={p.address} />
          )}
          <div className="panel form">
            <div className="section-title">
              <h3>Achievements</h3>
              <Icon name="trophy" />
            </div>
            {stats?.badges.length ? (
              <div className="badge-shelf">
                {stats.badges.map((b) => (
                  <div key={b}>
                    <span>✦</span>
                    <strong>{b}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <>
                {data.showActivity && (
                  <div className="badge-shelf locked">
                    <div>
                      <Icon name="nft" />
                      <strong>First Mint</strong>
                    </div>
                    <div>
                      <Icon name="bolt" />
                      <strong>First Launch</strong>
                    </div>
                    <div>
                      <Icon name="trophy" />
                      <strong>Grad Day</strong>
                    </div>
                  </div>
                )}
                <p className="small mute">
                  {data.showActivity
                    ? "Earn permanent badges with your onchain milestones."
                    : "Achievements aren’t displayed on this profile."}
                </p>
              </>
            )}
          </div>
          <div className="community-callout">
            <span className="eyebrow">BETTER TOGETHER</span>
            <h2>
              Your next idea
              <br />
              needs good company.
            </h2>
            <Link href="/explore" className="text-link">
              Find your people <Icon name="arrow" size={17} />
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}
function PrivateSummary({ address }: { address: string }) {
  const { data, isLoading, error } = useBalance({
    address: address as `0x${string}`,
    chainId: chain.id,
  });
  return (
    <div className="panel form private-summary">
      <span className="eyebrow">
        <Icon name="lock" size={13} />
        ONLY YOU
      </span>
      <span className="mute small">Wallet balance</span>
      <strong className="balance-number">
        {data
          ? Number(formatEther(data.value)).toFixed(4)
          : isLoading
            ? "…"
            : "—"}{" "}
        <small>ETH</small>
      </strong>
      {error && (
        <span className="small mute">Balance temporarily unavailable</span>
      )}
      <div className="feature-actions">
        <Link href="/earnings" className="text-link">
          Your earnings ↗
        </Link>
        <Link href="/messages" className="text-link">
          Inbox ↗
        </Link>
      </div>
      <p className="small mute">
        Private dashboard. This card isn’t on your public profile.
      </p>
    </div>
  );
}
function RealCollection({
  username,
  mode,
}: {
  username: string;
  mode: string;
}) {
  const [offset, setOffset] = useState(0);
  const { items, loading, error, nextOffset } = useCollection(
    offset,
    username,
    mode,
  );
  return (
    <>
      <div className="section-title">
        <h2>
          {mode === "created"
            ? "Created on Curveball"
            : "Collected on Curveball"}
        </h2>
        <span className="mute small">Confirmed ownership</span>
      </div>
      {loading ? (
        <p className="mute">Opening the collection…</p>
      ) : error ? (
        <p className="err">{error}</p>
      ) : items.length ? (
        <div className="profile-nfts">
          {items.map((item) => (
            <NftCard key={String(item.tokenId)} item={item} />
          ))}
        </div>
      ) : (
        <div className="panel empty">
          <div className="empty-icon">
            <Icon name="nft" size={30} />
          </div>
          <h2>
            {mode === "created"
              ? "Bring your first idea onchain."
              : "Your collection starts with one."}
          </h2>
          <p className="mute">
            {mode === "created"
              ? "Minted pieces appear here after confirmation."
              : "NFTs held by this wallet, including its active listings, appear here."}
          </p>
          <Link
            href={mode === "created" ? "/mint" : "/gallery"}
            className="btn btn-buy"
          >
            {mode === "created" ? "Create an NFT" : "Explore the gallery"}
            <Icon name="arrow" size={17} />
          </Link>
        </div>
      )}
      {(offset > 0 || nextOffset != null) && (
        <div className="pagination">
          <button
            className="btn btn-quiet"
            disabled={!offset}
            onClick={() => setOffset(Math.max(0, offset - 50))}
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
    </>
  );
}
