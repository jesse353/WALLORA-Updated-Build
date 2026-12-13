// Public, read-only event discovery from Solana's official events listing.
// Dates are included only when the linked event page exposes a machine-readable start date.
const SOURCE = "https://solana.com/events";
const READER = "https://r.jina.ai/http://lu.ma/solana?period=upcoming";
const ALLOWED = /^https?:\/\/(?:lu\.ma|luma\.com)\//i;

function decode(s) {
  return String(s || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}
function clean(s) {
  return decode(String(s || "").replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ").trim();
}
function category(title) {
  const t = title.toLowerCase();
  if (/hackathon|hacker house|buildathon/.test(t)) return "Hackathon";
  if (/governance|vote|validator|network upgrade|mainnet|testnet|release/.test(t)) return "Network";
  if (/conference|summit|breakpoint|accelerate/.test(t)) return "Conference";
  if (/workshop|bootcamp|demo day/.test(t)) return "Workshop";
  return "Community";
}
function parseDate(html) {
  const scripts = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
  for (const tag of scripts) {
    const raw = tag.replace(/^.*?>|<\/script>$/gis, "");
    try {
      const parsed = JSON.parse(raw);
      const stack = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (stack.length) {
        const obj = stack.pop();
        if (!obj || typeof obj !== "object") continue;
        if (Array.isArray(obj)) { stack.push(...obj); continue; }
        if (obj.startDate) {
          const d = new Date(obj.startDate);
          if (!Number.isNaN(d.getTime())) return { startAt: d.toISOString(), endAt: obj.endDate ? new Date(obj.endDate).toISOString() : null, place: obj.location?.name || obj.location?.address?.addressLocality || "" };
        }
        stack.push(...Object.values(obj));
      }
    } catch (_) {}
  }
  const m = html.match(/"(?:startAt|start_at|startDate)"\s*:\s*"([^"]+)"/i);
  if (m) {
    const d = new Date(m[1]);
    if (!Number.isNaN(d.getTime())) return { startAt: d.toISOString(), endAt: null, place: "" };
  }
  return { startAt: null, endAt: null, place: "" };
}
async function getDetails(url) {
  try {
    const res = await fetch(url, { headers: { "user-agent": "WALLORA-Solana-Pulse/1.0", "accept": "text/html" }, signal: AbortSignal.timeout(4500) });
    if (!res.ok) return { startAt: null, endAt: null, place: "" };
    const html = await res.text();
    return parseDate(html);
  } catch (_) { return { startAt: null, endAt: null, place: "" }; }
}
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=900, stale-while-revalidate=3600");
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "GET") return res.status(405).json({ success: false, error: "Method not allowed." });
  try {
    const response = await fetch(READER, { headers: { "accept": "text/plain", "x-return-format": "markdown" }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error("Official Solana event reader returned HTTP " + response.status + ".");
    const html = await response.text();
    const re = /\[([^\]]+)\]\((https?:\/\/(?:lu\.ma|luma\.com)\/[^)\s]+)\)/gi;
    const seen = new Set(), candidates = [];
    let m;
    while ((m = re.exec(html)) && candidates.length < 30) {
      const url = m[2].replace(/&amp;/g, "&").replace(/\/$/, "");
      const title = clean(m[1]);
      const path = new URL(url).pathname.replace(/^\\/+|\\/+$/g, "").toLowerCase();
      if (!ALLOWED.test(url) || !path || /^(discover|signin|solana|create|pricing|help|about|calendar)$/.test(path) || !title || title.length < 5 || /^(details|follow on luma|submit event on luma calendar|see past events|discover events|skip to content|sign in)$/i.test(title)) continue;
      if (seen.has(url)) continue;
      seen.add(url);
      candidates.push({ title: title.replace(/\s+(?:London|Online|Toronto|Montreal|Vancouver|Singapore|Mumbai|Accra|Seoul|Serbia|Canada|India)$/i, "").trim() || title, url });
    }
    const events = await Promise.all(candidates.slice(0, 12).map(async (e) => ({
      ...e, source: "Solana Foundation Luma calendar", category: category(e.title), ...(await getDetails(e.url))
    })));
    const now = Date.now();
    const upcoming = events.filter(e => !e.startAt || new Date(e.startAt).getTime() >= now - 86400000)
      .sort((a,b) => (a.startAt ? new Date(a.startAt).getTime() : Number.MAX_SAFE_INTEGER) - (b.startAt ? new Date(b.startAt).getTime() : Number.MAX_SAFE_INTEGER));
    return res.status(200).json({ success: true, source: SOURCE, checkedAt: new Date().toISOString(), events: upcoming });
  } catch (error) {
    return res.status(502).json({ success: false, error: error.message || "Unable to load official Solana events.", source: SOURCE });
  }
};
