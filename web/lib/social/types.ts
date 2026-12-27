export type Member = {
  address: string;
  username: string;
  displayName: string;
  bio: string;
  role: string;
  avatarSeed: string;
  avatarUrl: string;
  cover: number;
  website: string;
  createdAt: string;
  connections: number;
};
export type Preferences = {
  discoverable: boolean;
  showActivity: boolean;
  showCollection: boolean;
  messagePolicy: "everyone" | "connections" | "nobody";
};
export type MemberInput = Omit<
  Member,
  "address" | "createdAt" | "connections"
> &
  Preferences;
export type Session = {
  address: string | null;
  profile: (Member & Preferences) | null;
};
export type Relation =
  | "self"
  | "none"
  | "incoming"
  | "outgoing"
  | "connected"
  | "blocked"
  | "unavailable";
export type Message = {
  id: string;
  sender: string;
  recipient: string;
  body: string;
  createdAt: string;
  readAt: string | null;
};
