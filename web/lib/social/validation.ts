import type { MemberInput } from "./types";
export class SocialError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function validateProfile(value: Record<string, unknown>): MemberInput {
  const text = (key: string, max: number) => {
    if (
      typeof value[key] !== "string" ||
      (value[key] as string).trim().length > max
    )
      throw new SocialError(`Check ${key} (maximum ${max} characters)`);
    return (value[key] as string).trim();
  };
  const username = text("username", 24).toLowerCase();
  if (
    !/^[a-z0-9_]{3,24}$/.test(username) ||
    ["admin", "support", "curveball", "settings", "explore"].includes(username)
  )
    throw new SocialError(
      "Choose a handle with 3–24 letters, numbers or underscores. That handle may be reserved.",
    );
  const displayName = text("displayName", 40);
  if (!displayName) throw new SocialError("Enter a display name");
  const bio = text("bio", 280),
    role = text("role", 16),
    avatarSeed = text("avatarSeed", 64);
  if (
    !["Collector", "Creator", "Trader", "Builder"].includes(role) ||
    !avatarSeed
  )
    throw new SocialError("Choose a role and avatar");
  const cover = Number(value.cover);
  if (!Number.isInteger(cover) || cover < 0 || cover > 5)
    throw new SocialError("Choose a cover");
  const url = (key: string) => {
    const s = text(key, 500);
    if (!s) return "";
    try {
      const u = new URL(s);
      if (u.protocol !== "https:" || u.username || u.password)
        throw new Error();
      return u.href;
    } catch {
      throw new SocialError(`${key} must be an HTTPS URL`);
    }
  };
  const messagePolicy = value.messagePolicy;
  if (!["everyone", "connections", "nobody"].includes(String(messagePolicy)))
    throw new SocialError("Choose who can message you");
  for (const k of ["discoverable", "showActivity", "showCollection"])
    if (typeof value[k] !== "boolean")
      throw new SocialError("Check your privacy preferences");
  return {
    username,
    displayName,
    bio,
    role,
    avatarSeed,
    cover,
    avatarUrl: url("avatarUrl"),
    website: url("website"),
    discoverable: value.discoverable as boolean,
    showActivity: value.showActivity as boolean,
    showCollection: value.showCollection as boolean,
    messagePolicy: messagePolicy as MemberInput["messagePolicy"],
  };
}
export function messageText(input: unknown) {
  if (typeof input !== "string" || !input.trim() || input.trim().length > 2000)
    throw new SocialError("Messages must contain 1–2,000 characters");
  return input.trim();
}
