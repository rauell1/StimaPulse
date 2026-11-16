import { ImageResponse } from "next/og";
import { countyBySlug } from "@/features/marketing/counties";
import { shareCardFor } from "@/features/marketing/share-cards";
import { fetchSolarResource } from "@/lib/solar/nasa-power";
import { readBundledFile } from "@/lib/runtime/bundled-file";

// Loaded on first use: on Cloudflare Workers the files come from the assets binding, which is only reachable during a request.
let fonts: Promise<Buffer[]> | undefined;
const loadFonts = () => (fonts ??= Promise.all([
  readBundledFile("src/features/marketing/og-fonts/Inter-Regular.otf"),
  readBundledFile("src/features/marketing/og-fonts/Inter-Bold.otf"),
]).then((files) => files.map((file) => Buffer.from(file))).catch((error) => { fonts = undefined; throw error; }));

const INK = "#13241f", MOSS = "#275d4a", MUTED = "#5c6b64", PAPER = "#f5f4ed", ACID = "#d9f95f";

/** County cards add the county town's average sun hours when the solar lookup succeeds. */
async function countyStat(path: string) {
  const match = /^\/solar\/([a-z-]+)$/.exec(path);
  const county = match ? countyBySlug(match[1]) : undefined;
  if (!county) return { county: false, stat: null };
  const lookup = await fetchSolarResource(county.lat, county.lng);
  return { county: true, stat: lookup.ok ? { value: lookup.peakSunHours.toFixed(1), label: "peak sun hours a day" } : null };
}

/** Generated 1200x630 share image for a public page listed in the share-card registry. */
export async function GET(_request: Request, ctx: RouteContext<"/og/[[...path]]">) {
  const segments = (await ctx.params).path ?? [];
  const path = `/${segments.join("/")}`;
  const card = shareCardFor(path);
  if (!card) return new Response("Not found", { status: 404 });
  const [regular, bold] = await loadFonts();
  const { county, stat } = await countyStat(path);
  // A county card rendered without its figure (lookup failed) is cached briefly so the full card replaces it soon.
  const cacheControl = county && !stat ? "public, max-age=600, s-maxage=3600" : "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400";
  const titleSize = card.title.length > 70 ? 54 : card.title.length > 40 ? 64 : 76;

  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "72px 88px", background: PAPER, color: INK, fontFamily: "Inter" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
        <svg width="64" height="64" viewBox="0 0 100 100" fill="none"><path d="M74 18H43C15 18 14 53 35 53L44 42L69 61C89 77 73 82 60 82H24" stroke={MOSS} strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: -1.5 }}>StimaPulse</div>
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 48 }}>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: stat ? 700 : 1000 }}>
          <div style={{ color: MOSS, fontSize: 24, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>{card.eyebrow}</div>
          <div style={{ marginTop: 18, fontSize: titleSize, fontWeight: 700, lineHeight: 1.04, letterSpacing: -2.5 }}>{card.title}</div>
          <div style={{ marginTop: 24, color: MUTED, fontSize: 30, lineHeight: 1.35 }}>{card.subtitle}</div>
        </div>
        {stat && <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", padding: "32px 36px", borderRadius: 24, background: INK, color: "#fff", minWidth: 260 }}>
          <div style={{ color: ACID, fontSize: 96, fontWeight: 700, lineHeight: 1, letterSpacing: -3 }}>{stat.value}</div>
          <div style={{ marginTop: 12, color: "#c8d3cf", fontSize: 24 }}>{stat.label}</div>
        </div>}
      </div>
      <div style={{ color: MOSS, fontSize: 24, fontWeight: 700 }}>stimapulse.com</div>
    </div>,
    {
      width: 1200, height: 630,
      fonts: [{ name: "Inter", data: regular, weight: 400, style: "normal" }, { name: "Inter", data: bold, weight: 700, style: "normal" }],
      headers: { "Cache-Control": cacheControl },
    },
  );
}
