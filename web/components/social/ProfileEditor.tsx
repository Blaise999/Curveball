"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useIdentity } from "@/components/auth/AccountProvider";
import { useSocial } from "./SocialProvider";
import { Avatar, Cover, coverNames, Icon } from "./Identity";
import { suggestedProfile } from "@/lib/social/demo";
import { socialApi } from "@/lib/social/client";
import type { MemberInput } from "@/lib/social/types";
export function ProfileEditor() {
  const { session, refresh } = useSocial(),
    router = useRouter();
  const {state}=useIdentity();
  const existing = session.profile;
  const [form, setForm] = useState<MemberInput>(() =>
      existing
        ? { ...existing }
        : {
            username: "",
            displayName: state?.account?.name || "",
            bio: "",
            role: "Collector",
            avatarSeed: session.address || "curveball",
            avatarUrl: "",
            cover: 0,
            website: "",
            discoverable: true,
            showActivity: true,
            showCollection: true,
            messagePolicy: "connections",
          },
    ),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const set = <K extends keyof MemberInput>(k: K, v: MemberInput[K]) =>
    setForm((p) => ({ ...p, [k]: v }));
  async function save(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      await socialApi("profile", form);
      await refresh();
      router.push("/profile");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {existing ? "MAKE IT YOURS" : "WELCOME TO CURVEBALL"}
          </span>
          <h1>
            {existing ? "Edit your identity." : "Every wallet has a story."}
          </h1>
          <p className="mute">
            {existing
              ? "Your corner of the onchain world."
              : "Start with a name. Find your people. Build something worth collecting."}
          </p>
        </div>
      </div>
      <form className="editor-layout" onSubmit={save}>
        <div className="stack">
          <section className="panel form">
            <div className="section-title">
              <h2>Public identity</h2>
              <span className="pill">
                <Icon name="user" size={14} />
                Visible to everyone
              </span>
            </div>
            <div className="form-two">
              <label className="label">
                Display name
                <input
                  required
                  maxLength={40}
                  className="field"
                  value={form.displayName}
                  placeholder="What should we call you?"
                  onChange={(e) => set("displayName", e.target.value)}
                />
              </label>
              <label className="label">
                Unique handle
                <input
                  required
                  pattern="[a-z0-9_]{3,24}"
                  maxLength={24}
                  className="field"
                  value={form.username}
                  placeholder="your_handle"
                  onChange={(e) =>
                    set("username", e.target.value.toLowerCase())
                  }
                />
              </label>
            </div>
            <button
              className="text-link"
              type="button"
              onClick={() =>
                setForm((p) => ({ ...p, ...suggestedProfile(), avatarUrl: "" }))
              }
            >
              <Icon name="bolt" size={16} />
              Generate a name & avatar
            </button>
            <label className="label">
              Your bio
              <textarea
                className="field"
                rows={3}
                maxLength={280}
                value={form.bio}
                placeholder="What are you creating, collecting, or curious about?"
                onChange={(e) => set("bio", e.target.value)}
              />
              <span className="small">{form.bio.length}/280</span>
            </label>
            <div className="form-two">
              <label className="label">
                Your world
                <select
                  className="field"
                  value={form.role}
                  onChange={(e) => set("role", e.target.value)}
                >
                  {["Collector", "Creator", "Trader", "Builder"].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label className="label">
                Website (optional)
                <input
                  type="url"
                  className="field"
                  maxLength={500}
                  placeholder="https://your.site"
                  value={form.website}
                  onChange={(e) => set("website", e.target.value)}
                />
              </label>
            </div>
            <label className="label">
              Avatar image URL (optional)
              <input
                type="url"
                className="field"
                maxLength={500}
                placeholder="https://… or keep your generated avatar"
                value={form.avatarUrl}
                onChange={(e) => set("avatarUrl", e.target.value)}
              />
            </label>
            <p className="small mute">
              Your display name, handle, bio, website and wallet address are
              public. Use a pseudonym if you prefer.
            </p>
          </section>
          <section className="panel form">
            <h2>Choose your atmosphere</h2>
            <div className="cover-picker">
              {coverNames.map((name, i) => (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  aria-pressed={form.cover === i}
                  onClick={() => set("cover", i)}
                >
                  <Cover variant={i} />
                  <span>{name}</span>
                </button>
              ))}
            </div>
          </section>
          <section className="panel form">
            <div className="section-title">
              <h2>Privacy & connections</h2>
              <Icon name="lock" />
            </div>
            {(
              [
                [
                  "discoverable",
                  "Appear in Explore",
                  "Let people discover your profile. Your direct profile link still works.",
                ],
                [
                  "showCollection",
                  "Show my NFT collection",
                  "Display NFTs you created and currently hold.",
                ],
                [
                  "showActivity",
                  "Show my onchain activity",
                  "Display trading stats, achievements and recent actions.",
                ],
              ] as const
            ).map(([key, title, description]) => (
              <label className="toggle-row" key={key}>
                <span>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={form[key]}
                  onChange={(e) => set(key, e.target.checked)}
                />
              </label>
            ))}
            <label className="label">
              Who can message you?
              <select
                className="field"
                value={form.messagePolicy}
                onChange={(e) =>
                  set(
                    "messagePolicy",
                    e.target.value as MemberInput["messagePolicy"],
                  )
                }
              >
                <option value="connections">My connections</option>
                <option value="everyone">Any signed-in member</option>
                <option value="nobody">Nobody — close my inbox</option>
              </select>
            </label>
            <p className="note">
              These choices control your Curveball profile. Wallet transactions
              remain public on the blockchain. Messages are stored privately on
              our server, not end-to-end encrypted.
            </p>
          </section>
          {error && (
            <p className="err" role="alert">
              {error}
            </p>
          )}
          <button disabled={saving} className="btn btn-buy">
            {saving
              ? "Saving…"
              : existing
                ? "Save changes"
                : "Create my profile"}
            <Icon name="arrow" size={18} />
          </button>
        </div>
        <aside className="editor-preview">
          <div className="panel member-card">
            <Cover variant={form.cover} />
            <div className="member-card-body">
              <Avatar seed={form.avatarSeed} url={form.avatarUrl} size={80} />
              <span className="pill">{form.role}</span>
              <h2>{form.displayName || "Your name here"}</h2>
              <p className="handle">@{form.username || "your_handle"}</p>
              <p className="mute">
                {form.bio || "A new identity. Endless possibilities."}
              </p>
            </div>
          </div>
          <p className="small mute">
            A little preview of how the community sees you.
          </p>
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => {
              set("avatarSeed", crypto.randomUUID());
              set("avatarUrl", "");
            }}
          >
            Shuffle avatar <Icon name="bolt" size={16} />
          </button>
        </aside>
      </form>
    </>
  );
}
