import { featuredArt } from "@/lib/nft/basepaint";
import { nativeEnabled } from "@/lib/nft/config";
import { NextResponse } from "next/server";
import { socialStore } from "@/lib/server/social";
import { sessionAddress } from "@/lib/server/social-auth";
import { indexedEvents } from "@/lib/server/profiles";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const offset = Math.max(0, Number(params.get("offset") || 0));
    if (!Number.isInteger(offset))
      return NextResponse.json({ error: "Invalid offset" }, { status: 400 });
    const handle = params.get("profile");
    if (!handle && (!nativeEnabled || params.get("source") === "basepaint")) {
      const featured = offset === 0 ? await featuredArt() : [];
      return NextResponse.json(
        {
          items: [],
          nextOffset: null,
          featured,
          source: "basepaint",
          nativeEnabled,
        },
        { headers: { "Cache-Control": "public, max-age=600, s-maxage=86400" } },
      );
    }
    if (!nativeEnabled)
      return NextResponse.json({
        items: [],
        nextOffset: null,
        nativeEnabled: false,
      });
    let profileAddress = "";
    if (handle) {
      const store = socialStore();
      const member = await store.byUsername(handle);
      const viewer = await sessionAddress();
      if (
        !member ||
        (!member.show_collection && viewer !== member.address) ||
        (viewer &&
          viewer !== member.address &&
          (await store.blocked(viewer, member.address)))
      )
        return NextResponse.json(
          { error: "Collection is not displayed on this profile" },
          { status: 403 },
        );
      profileAddress = member.address;
    }
    const events = await indexedEvents();
    const nfts = new Map<
      string,
      {
        tokenId: string;
        owner: string;
        creator: string;
        uri: string;
        listingId?: string;
        price?: string;
        seller?: string;
      }
    >();
    const listingToken = new Map<string, string>();
    for (const e of events) {
      const a = e.args;
      if (e.contract === "NFT" && e.name === "Created")
        nfts.set(a.tokenId, {
          tokenId: a.tokenId,
          owner: a.creator,
          creator: a.creator,
          uri: a.metadataURI,
        });
      if (e.contract === "NFT" && e.name === "Transfer") {
        const item = nfts.get(a.tokenId);
        if (item) item.owner = a.to;
      }
      if (
        e.contract === "MARKET" &&
        e.name === "Listed" &&
        a.nft.toLowerCase() === process.env.NEXT_PUBLIC_NFT?.toLowerCase()
      ) {
        listingToken.set(a.id, a.tokenId);
        const item = nfts.get(a.tokenId);
        if (item)
          Object.assign(item, {
            listingId: a.id,
            price: a.price,
            seller: a.seller,
          });
      }
      if (
        e.contract === "MARKET" &&
        ["Sold", "Cancelled", "PriceChanged"].includes(e.name)
      ) {
        const item = nfts.get(listingToken.get(a.id) || "");
        if (item) {
          if (e.name === "PriceChanged") item.price = a.newPrice;
          else {
            delete item.listingId;
            delete item.price;
            delete item.seller;
          }
        }
      }
    }
    const all = [...nfts.values()]
      .filter(
        (n) =>
          !profileAddress ||
          (params.get("mode") === "created"
            ? n.creator.toLowerCase() === profileAddress
            : (n.seller || n.owner).toLowerCase() === profileAddress),
      )
      .sort((a, b) => (BigInt(a.tokenId) > BigInt(b.tokenId) ? -1 : 1));
    return NextResponse.json(
      {
        items: all.slice(offset, offset + 50),
        nextOffset: offset + 50 < all.length ? offset + 50 : null,
      },
      { headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Gallery index is unavailable" },
      { status: 503 },
    );
  }
}
