import { NextRequest, NextResponse } from "next/server";
import { sameOrigin, rateLimit } from "@/lib/server/security";

export const runtime = "nodejs";

/**
 * Builds a standard ERC-721 metadata document from the mint form and pins it to
 * IPFS, returning the ipfs URI the contract stores as tokenURI. Pinning (rather
 * than a mutable URL) means the metadata a token points at is fixed at mint —
 * it can't be swapped for something else after the piece gains attention.
 *
 * The image is expected to already be a pinned URI from /api/pin.
 */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({error:"Invalid origin"},{status:403});
  try { if (!await rateLimit(req,"pinning",20)) return NextResponse.json({error:"Upload limit reached"},{status:429}); }
  catch { return NextResponse.json({error:"Upload service unavailable"},{status:503}); }
  const jwt = process.env.PINATA_JWT;
  if (!jwt) {
    return NextResponse.json(
      { error: "Metadata pinning isn't configured. Set PINATA_JWT." },
      { status: 501 }
    );
  }

  const { name, description, image } = (await req.json()) as {
    name?: string;
    description?: string;
    image?: string;
  };

  if (typeof name !== "string" || !name.trim() || name.length > 60 || typeof image !== "string" || !/^(ipfs:\/\/|https:\/\/)/.test(image) || image.length > 1000 || (description !== undefined && (typeof description !== "string" || description.length > 280))) {
    return NextResponse.json({ error: "Name and image are required." }, { status: 400 });
  }

  const metadata = { name, description: description ?? "", image };

  const res = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${jwt}` },
    body: JSON.stringify({ pinataContent: metadata }),
  });

  if (!res.ok) {
    return NextResponse.json({ error: "Pinning failed. Try again." }, { status: 502 });
  }

  const { IpfsHash } = (await res.json()) as { IpfsHash: string };
  const gateway = process.env.NEXT_PUBLIC_IPFS_GATEWAY ?? "https://ipfs.io/ipfs";
  return NextResponse.json({ uri: `ipfs://${IpfsHash}`, cid: IpfsHash });
}
