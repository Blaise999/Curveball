"use client";
import { Icon } from "../social/Identity";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAccount, useConnect } from "wagmi";
import { useSocial } from "../social/SocialProvider";
import { authApi, useIdentity } from "./AccountProvider";
export function Splash({ onGuest }: { onGuest: () => void }) {
  const router = useRouter(),
    { state, error: serviceError, refresh } = useIdentity(),
    { address, isConnected } = useAccount(),
    { connectAsync, connectors } = useConnect(),
    social = useSocial();
  const [mode, setMode] = useState<"create" | "login" | null>(null),
    [email, setEmail] = useState(""),
    [code, setCode] = useState(""),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("error"))
      setError("Sign-in expired or was cancelled. Please try again.");
  }, []);
  async function oauth(provider: string) {
    setBusy(provider);
    setError("");
    try {
      const d = await authApi("oauth", { provider });
      window.location.assign(d.url);
    } catch (e) {
      setError((e as Error).message);
      setBusy("");
    }
  }
  async function emailSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy("email");
    setError("");
    try {
      if (sent) {
        await authApi("verify", { email, code });
        await refresh();
        router.push("/profile");
      } else {
        await authApi("email", { email, create: mode === "create" });
        setSent(true);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function wallet() {
    setError("");
    if (!isConnected) {
      setBusy("wallet");
      try {
        if (!connectors[0])
          throw new Error(
            "Open Curveball in a wallet browser or install a wallet extension.",
          );
        await connectAsync({ connector: connectors[0] });
      } catch (e) {
        setError((e as Error).message.split("\n")[0]);
      } finally {
        setBusy("");
      }
      return;
    }
    await social.signIn();
  }
  useEffect(() => {
    if (social.session.address) {
      void refresh();
      router.push("/profile");
    }
  }, [social.session.address, router]);
  return (
    <main className="splash">
      <section className="poster">
        <a href="/" className="lockup">
          <img src="/icon.svg" alt="" width="46" />
          curveball
        </a>
        <div className="print" aria-hidden="true">
          <img src="/curve.webp" alt="" />
          <b>✦</b>
          <b>✦</b>
        </div>
        <h1>
          Find your
          <br />
          curve.
        </h1>
        <div className="edition">
          FIG. 01 <span>CONTINUOUS LOOP</span>
        </div>
      </section>
      <section className="splash-entry">
        <div className="splash-entry-inner">
          <span className="network">
            <i /> Built on Base
          </span>
          <h2>
            {mode === "login"
              ? "Welcome back"
              : mode === "create"
                ? "Create account"
                : "Welcome to Curveball"}
          </h2>
          <p className="splash-sub">
            {mode
              ? "Enter your email to get a one-time code."
              : "Discover digital art, launch tokens, and follow the creators behind them."}
          </p>
          <div className="splash-auth-options">
            {state?.providers.google && (
              <button
                className="splash-button provider"
                disabled={!!busy || !state?.providers.google}
                onClick={() => oauth("google")}
              >
                <span className="google-g">G</span>Continue with Google
              </button>
            )}
            {state?.providers.github && (
              <button
                className="splash-button provider"
                disabled={!!busy}
                onClick={() => oauth("github")}
              >
                <span>⌘</span>Continue with GitHub
              </button>
            )}
            {state?.providers.email && (
              <>
                {!mode ? (
                  <>
                    <button
                      className="splash-button primary"
                      onClick={() => {
                        setMode("create");
                        setSent(false);
                      }}
                    >
                      Create account <Icon name="arrow" size={18} />
                    </button>
                    <div className="splash-existing">
                      Already have an account?{" "}
                      <button
                        onClick={() => {
                          setMode("login");
                          setSent(false);
                        }}
                      >
                        Sign in
                      </button>
                    </div>
                  </>
                ) : (
                  <form onSubmit={emailSubmit} className="splash-email-form">
                    <label>
                      Email address
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        disabled={sent}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                      />
                    </label>
                    {sent && (
                      <label>
                        Email code
                        <input
                          inputMode="numeric"
                          pattern="[0-9]{6,8}"
                          maxLength={8}
                          autoComplete="one-time-code"
                          value={code}
                          onChange={(e) => setCode(e.target.value)}
                          required
                          placeholder="Code from your inbox"
                        />
                      </label>
                    )}
                    <button
                      className="splash-button primary"
                      disabled={!!busy || !state?.providers.email}
                    >
                      {busy === "email"
                        ? "Please wait…"
                        : sent
                          ? "Let me in"
                          : mode === "create"
                            ? "Create account with email"
                            : "Send sign-in code"}
                    </button>
                    <p className="splash-fine">
                      {sent
                        ? "Check your inbox. Your code is single-use."
                        : "No password to remember. We’ll email you a sign-in code."}
                    </p>
                    <button
                      type="button"
                      className="splash-text-button"
                      onClick={() => {
                        setMode(null);
                        setSent(false);
                        setCode("");
                        setError("");
                      }}
                    >
                      ← Other ways to join
                    </button>
                  </form>
                )}
              </>
            )}
            <button
              className={
                state?.providers.email
                  ? "splash-button wallet"
                  : "splash-button primary"
              }
              disabled={!!busy || social.busy}
              onClick={wallet}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M20 8V6H5a2 2 0 0 1 0-4h13v4M3 4v15q0 2 2 2h15V8M21 11h-6v5h6z" />
              </svg>
              {social.busy
                ? "Approve the free sign-in message…"
                : isConnected
                  ? "Sign in with connected wallet"
                  : "Continue with wallet"}
            </button>
          </div>
          {(error || social.error || serviceError) && (
            <p className="splash-error" role="alert">
              {error || social.error || serviceError}
            </p>
          )}
          <p className="splash-fine">
            Signing in with a wallet is free and requires no token approvals.
          </p>
          <button className="splash-text-button splash-guest" onClick={onGuest}>
            Explore as guest <Icon name="arrow" size={18} />
          </button>
        </div>
      </section>
    </main>
  );
}
