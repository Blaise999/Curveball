// Snapshot of public edition metadata for days 101–116, used if BasePaint is unavailable.
import editions from "./basepaint.json";
export type Edition = (typeof editions)[number];
export const basePaintContract = "0xBa5e05cb26b78eDa3A2f8e3b3814726305dcAc83";
export const artURL = (day: number) =>
  `https://basepaint.xyz/api/art/image?day=${day}`;
export async function featuredArt() {
  return Promise.all(
    editions.map(async (fallback) => {
      const day = fallback.day;
      try {
        const r = await fetch(`https://basepaint.xyz/api/art/${day}`, {
          next: { revalidate: 86400 },
          signal: AbortSignal.timeout(4000),
        });
        if (!r.ok) return fallback;
        const data = await r.json();
        if (String(data.tokenId) !== String(day) || data.image !== artURL(day))
          return fallback;
        const attr = (name: string) =>
          data.attributes.find(
            (a: { trait_type: string }) => a.trait_type === name,
          )?.value;
        const title = attr("Theme"),
          artists = Number(attr("Contributor Count")),
          editions = Number(attr("Print Run"));
        if (
          typeof title !== "string" ||
          !title.trim() ||
          !Number.isSafeInteger(artists) ||
          !Number.isSafeInteger(editions)
        )
          return fallback;
        return { day, title, artists, editions };
      } catch {
        return fallback;
      }
    }),
  );
}
