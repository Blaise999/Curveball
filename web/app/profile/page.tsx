"use client";
import { Suspense } from "react";
import { useSocial, SignInGate } from "@/components/social/SocialProvider";
import { ProfileEditor } from "@/components/social/ProfileEditor";
import { ProfileView } from "@/components/social/ProfileView";
export default function Profile() {
  const { session } = useSocial();
  if (!session.address) return <SignInGate />;
  if (!session.profile) return <ProfileEditor key={session.address} />;
  return (
    <Suspense fallback={<p>Loading profile…</p>}>
      <ProfileView username={session.profile.username} owner />
    </Suspense>
  );
}
