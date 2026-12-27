import Link from "next/link";
import type { Member } from "@/lib/social/types";
import { Avatar, Cover, Icon } from "./Identity";
export function MemberCard({ member }: { member: Member }) {
  const href = `/u/${member.username}`;
  return (
    <Link href={href} className="panel member-card">
      <Cover variant={member.cover} />
      <div className="member-card-body">
        <div className="member-top">
          <Avatar seed={member.avatarSeed} url={member.avatarUrl} size={66} />
          <span className="pill">{member.role}</span>
        </div>
        <h2>{member.displayName}</h2>
        <p className="handle">@{member.username}</p>
        <p className="member-bio">
          {member.bio || "New here. The story starts now."}
        </p>
        <div className="member-footer">
          <span>
            {member.connections} connections
          </span>
          <span className="text-link">
            View profile <Icon name="arrow" size={16} />
          </span>
        </div>
      </div>
    </Link>
  );
}
