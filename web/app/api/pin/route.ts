import { NextRequest, NextResponse } from "next/server";
import { sameOrigin, rateLimit } from "@/lib/server/security";

/**
 * Pins a token image to IPFS.
 *
 * Why this exists rather than a URL field: a raw URL means the image can be
 * swapped after launch. Someone lists a token with a harmless picture, it
 * trends on the board, and the host quietly repoints the file at something
 * else — with your domain around it. Pinning to IPFS makes the image
 * content-addressed, so the thing on the board is the thing that was launched.
 *
 * Requires PINATA_JWT. Any pinning service works; swap the fetch below.
 */

const MAX_BYTES = 3 * 1024 * 1024;
const ALLOWED = ["image/png", "image/jpeg", "image/gif", "image/webp"];

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({error:"Invalid origin"},{status:403});
  try { if (!await rateLimit(req,"pinning",20)) return NextResponse.json({error:"Upload limit reached"},{status:429}); }
  catch { return NextResponse.json({error:"Upload service unavailable"},{status:503}); }
  const jwt = process.env.PINATA_JWT;
  if (!jwt) {
    return NextResponse.json(
      { error: "Image upload isn't configured. Set PINATA_JWT." },
      { status: 501 }
    );
  }

  const form = await req.formData();
  const file = form.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file received." }, { status: 400 });
  }
  if (!ALLOWED.includes(file.type)) {
    return NextResponse.json(
      { error: "PNG, JPEG, GIF or WebP only." },
      { status: 415 }
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Keep it under 3MB." },
      { status: 413 }
    );
  }

  const body = new FormData();
  body.append("file", file);

  const res = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}` },
    body,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: "Pinning failed. Try again in a moment." },
      { status: 502 }
    );
  }

  const { IpfsHash } = (await res.json()) as { IpfsHash: string };
  const gateway = process.env.NEXT_PUBLIC_IPFS_GATEWAY ?? "https://ipfs.io/ipfs";

  return NextResponse.json({ uri: `${gateway}/${IpfsHash}`, cid: IpfsHash });
}
