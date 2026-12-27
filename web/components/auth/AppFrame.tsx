"use client";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useIdentity } from "./AccountProvider";
import { Splash } from "./Splash";
import { Nav } from "../Nav";
export function AppFrame({ children }: { children: ReactNode }) {
  const { state, loading } = useIdentity(),
    path = usePathname(),
    router = useRouter();
  const [guest, setGuest] = useState(false),
    [ready, setReady] = useState(false);
  useEffect(() => {
    setGuest(localStorage.getItem("cb_browse") === "yes");
    setReady(true);
  }, []);
  useEffect(() => {
    if (state?.authenticated) {
      setGuest(false);
      localStorage.removeItem("cb_browse");
    }
  }, [state?.authenticated]);
  useEffect(() => {
    if (path === "/welcome" && state?.authenticated) router.replace("/profile");
  }, [path, state?.authenticated, router]);
  const publicProfile = path.startsWith("/u/");
  if (!ready || loading)
    return (
      <div className="splash-loading" role="status">
        <img src="/icon.svg" width="52" alt="" />
        <p>Opening Curveball…</p>
      </div>
    );
  if (
    (path === "/welcome" || (!state?.authenticated && !guest)) &&
    !publicProfile
  )
    return (
      <Splash
        onGuest={() => {
          localStorage.setItem("cb_browse", "yes");
          setGuest(true);
          if (path === "/welcome") router.replace("/");
        }}
      />
    );
  return (
    <>
      <Nav />
      <div className="shell">{children}</div>
    </>
  );
}
