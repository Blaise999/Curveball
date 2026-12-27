"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { MemberCard } from "@/components/social/MemberCard";
import { Icon, Avatar } from "@/components/social/Identity";
import { socialApi } from "@/lib/social/client";
import type { Member } from "@/lib/social/types";
import { useSocial } from "@/components/social/SocialProvider";
export default function Explore() {
  const { session } = useSocial();
  const [q, setQ] = useState(""),
    [search, setSearch] = useState(""),
    [role, setRole] = useState(""),
    [offset, setOffset] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q);
      setOffset(0);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const query = useQuery({
    queryKey: ["social-explore", search, role, offset, session.address],
    queryFn: () =>
      socialApi<{ items: Member[]; nextOffset: number | null }>(
        `explore?q=${encodeURIComponent(search)}&role=${role}&offset=${offset}`,
      ),
    retry: false,
    refetchInterval: false,
  });
  const items = query.data?.items || [];
  return (
    <>
      <section className="explore-hero">
        <div>
          <span className="eyebrow">
            <span className="live-dot" />
            THE PEOPLE BEHIND THE WALLETS
          </span>
          <h1>
            Find your <em>orbit.</em>
          </h1>
          <p>
            Artists. Collectors. Builders. Your next connection
            <br className="desktop-only" /> could be the start of something
            extraordinary.
          </p>
          <div className="feature-actions">
            <Link href="/profile" className="btn btn-buy">
              Make your mark <Icon name="arrow" size={17} />
            </Link>
            <span className="small mute">
              Your wallet is just the beginning.
            </span>
          </div>
        </div>
        <div className="orbit-people" aria-hidden="true">
          <div className="orbit-track" />
          <div className="orbit-track inner" />
          {(query.data?.items || [])
            .slice(0, 5)
            .map((p, i) => (
              <div key={p.username} className={`orbit-person person-${i}`}>
                <Avatar seed={p.avatarSeed} size={i === 0 ? 102 : 66} />
              </div>
            ))}
          <div className="orbit-star">✳</div>
        </div>
      </section>
      <div className="section-title">
        <div>
          <span className="eyebrow">GOOD COMPANY</span>
          <h2>Discover the community</h2>
        </div>
      </div>
      <div className="explore-toolbar">
        <label className="search-field">
          <Icon name="search" />
          <input
            aria-label="Search members"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search a name or @handle"
          />
        </label>
        <div className="filter-pills">
          {["", "Collector", "Creator", "Trader", "Builder"].map((r) => (
            <button
              key={r}
              aria-pressed={role === r}
              onClick={() => {
                setRole(r);
                setOffset(0);
              }}
            >
              {r || "Everyone"}
            </button>
          ))}
        </div>
      </div>
      {query.isLoading ? (
        <div className="member-grid">
          {[1, 2, 3].map((i) => (
            <div key={i} className="panel skeleton-card skel" />
          ))}
        </div>
      ) : query.error ? (
        <div className="panel empty">
          <h2>The community is taking a moment.</h2>
          <p className="mute">{query.error.message}</p>
          <div className="feature-actions">
            <button className="btn btn-quiet" onClick={() => query.refetch()}>
              Try again
            </button>
          </div>
        </div>
      ) : items.length ? (
        <div className="member-grid">
          {items.map((p) => (
            <MemberCard key={p.address} member={p} />
          ))}
        </div>
      ) : (
        <div className="panel empty">
          <Icon name="explore" size={34} />
          <h2>
            {search || role
              ? "No matches in this orbit."
              : "A new community starts with you."}
          </h2>
          <p className="mute">
            {search || role
              ? "Try another name or filter."
              : "Create the first wallet-backed profile and bring the community to life."}
          </p>
          <div className="feature-actions">
            <Link href="/profile" className="btn btn-buy">
              Create my profile
            </Link>
          </div>
        </div>
      )}
      {(offset > 0 ||
          (query.data?.nextOffset !== null &&
            query.data?.nextOffset !== undefined)) && (
          <div className="pagination">
            <button
              className="btn btn-quiet"
              disabled={!offset}
              onClick={() => setOffset(Math.max(0, offset - 24))}
            >
              Previous
            </button>
            <button
              className="btn btn-quiet"
              disabled={query.data?.nextOffset == null}
              onClick={() => setOffset(query.data!.nextOffset!)}
            >
              Next
            </button>
          </div>
        )}
    </>
  );
}
