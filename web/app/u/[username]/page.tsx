import { Suspense } from "react";
import { ProfileView } from "@/components/social/ProfileView";
export default async function PublicProfile({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  return (
    <Suspense fallback={<p className="mute">Loading profile…</p>}>
      <ProfileView username={username} />
    </Suspense>
  );
}
