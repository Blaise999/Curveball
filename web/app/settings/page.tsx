"use client";
import { useSocial, SignInGate } from "@/components/social/SocialProvider";
import { ProfileEditor } from "@/components/social/ProfileEditor";
export default function Settings() {
  const { session } = useSocial();
  return session.address ? (
    <ProfileEditor key={session.address} />
  ) : (
    <SignInGate />
  );
}
