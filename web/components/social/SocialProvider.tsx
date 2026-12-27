"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAccount, useSignMessage } from "wagmi";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { socialApi } from "@/lib/social/client";
import type { Session } from "@/lib/social/types";
import { useIdentity } from "@/components/auth/AccountProvider";
import { Icon } from "./Identity";
const Context = createContext<{
  session: Session;
  busy: boolean;
  error: string;
  signIn: () => Promise<void>;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}>({
  session: { address: null, profile: null },
  busy: false,
  error: "",
  signIn: async () => {},
  refresh: async () => {},
  signOut: async () => {},
});
export const useSocial = () => useContext(Context);
export function SocialProvider({ children }: { children: ReactNode }) {
  const { address, isConnected } = useAccount(),
    { signMessageAsync } = useSignMessage(),
    qc = useQueryClient(),
    path = usePathname();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [dismissed, setDismissed] = useState("");
  const current = useRef(address);
  current.current = address;
  const query = useQuery({
    queryKey: ["social-session"],
    queryFn: () => socialApi<Session>("me"),
    retry: false,
    refetchInterval: false,
    staleTime: 60000,
  });
  const session = query.data || { address: null, profile: null };
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["account-session"] });
    await qc.invalidateQueries({ queryKey: ["social-session"] });
    await qc.invalidateQueries({ queryKey: ["social-profile"] });
  };
  const signOut = async () => {
    await socialApi("logout", {});
    qc.removeQueries({
      predicate: (q) => String(q.queryKey[0]).startsWith("social-"),
    });
    localStorage.removeItem("cb_browse");
    await qc.invalidateQueries({queryKey:["account-session"]});
    setDismissed(address || "");
  };
  const signIn = async () => {
    if (!address || busy) return;
    const start = address;
    setBusy(true);
    setError("");
    try {
      const c = await socialApi<{ nonce: string; message: string }>(
        "challenge",
        { address },
      );
      const signature = await signMessageAsync({ message: c.message });
      if (current.current !== start)
        throw new Error("Wallet changed. Please sign in again.");
      await socialApi("verify", { nonce: c.nonce, signature });
      if (current.current !== start) {
        await socialApi("logout", {});
        throw new Error("Wallet changed. Please sign in again.");
      }
      await refresh();
    } catch (e) {
      setError((e as Error).message.split("\n")[0]);
    } finally {
      setBusy(false);
    }
  };
  const previous = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (previous.current && previous.current !== address) {
      qc.removeQueries({
        predicate: (q) => String(q.queryKey[0]).startsWith("social-"),
      });
      setError("");
    }
    previous.current = address;
  }, [address, qc]);
  const prompt =
    !!session.address &&
    !path.startsWith("/welcome") &&
    isConnected &&
    address &&
    dismissed !== address &&
    !session.profile &&
    !path.startsWith("/profile") &&
    !path.startsWith("/settings");
  return (
    <Context.Provider
      value={{
        session,
        busy,
        error: error || query.error?.message || "",
        signIn,
        refresh,
        signOut,
      }}
    >
      {children}
      {prompt && (
        <div
          className="onboarding-toast"
          role="region"
          aria-label="Set up your profile"
        >
          <div className="toast-icon">
            <Icon name="user" />
          </div>
          <div>
            <strong>Your wallet. Your identity.</strong>
            <p>Pick a name, make it yours, find your people.</p>
            <Link className="text-link" href="/profile">
              Set up my profile <Icon name="arrow" size={14} />
            </Link>
          </div>
          <button
            aria-label="Remind me later"
            className="icon-btn"
            onClick={() => setDismissed(address)}
          >
            <Icon name="close" />
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
export function SignInGate() {
  const { address } = useAccount();
  const { busy, error, signIn } = useSocial();
  const {state}=useIdentity();
  return (
    <div className="panel empty profile-gate">
      <div className="empty-icon">
        <Icon name="wallet" size={32} />
      </div>
      <span className="eyebrow">MY PROFILE</span>
      <h2>Your creator profile</h2>
      <p className="mute">
        {address
          ? state?.account ? "Sign a free message to link this wallet to your account and open its profile." : "Sign a free message to create or open your profile."
          : state?.account ? "You’re signed in. Connect your wallet above to link your onchain identity and complete your profile." : "Connect a wallet to show your collection, track launches, and message other creators."}
      </p>
      {address && (
        <button className="btn btn-buy" disabled={busy} onClick={signIn}>
          {busy ? "Check your wallet…" : "Sign in with wallet"}
          <Icon name="arrow" size={17} />
        </button>
      )}
      {!state?.authenticated && <Link href="/welcome" className="text-link">View sign-in options ↗</Link>}
      <p className="small mute">
        No gas. No token approvals. Your funds stay in your wallet.
      </p>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
