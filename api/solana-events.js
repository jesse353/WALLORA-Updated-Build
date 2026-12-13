// Public Solana Foundation events calendar via Luma's public calendar feed.
// No Luma API key is required for this public read-only calendar endpoint.
const CALENDAR_ID = "cal-J8WZ4jDbwzD9TWi";
const CALENDAR_URL = "https://luma.com/calendar/" + CALENDAR_ID;
const FEED_URL = "https://api.lu.ma/calendar/get-items?calendar_api_id=" + CALENDAR_ID + "&period=future&pagination_limit=50";

function category(event) {
  const labels = (event.tags || []).map(t => typeof t === "string" ? t : t.name || "").join(" ").toLowerCase();
  const title = String(event.name || "").toLowerCase();
  const all = labels + " " + title;
  if (/hackathon|hacker house|buildathon/.test(all)) return "Hackathon";
  if (/governance|vote|validator|network upgrade|mainnet|testnet|release/.test(all)) return "Network";
  if (/conference|summit|breakpoint|accelerate/.test(all)) return "Conference";
  if (/workshop|bootcamp|demo day/.test(all)) return "Workshop";
  return "Community";
}
function validDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
function eventUrl(event) {
  if (event.url && /^https:\/\/(?:lu\.ma|luma\.com)\//i.test(event.url)) return event.url;
  const slug = event.url_slug || event.slug;
  if (slug && /^[a-z0-9-]+$/i.test(slug)) return "https://luma.com/" + slug;
  return CALENDAR_URL;
}
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=600, stale-while-revalidate=1800");
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "GET") return res.status(405).json({ success: false, error: "Method not allowed." });
  try {
    const response = await fetch(FEED_URL, {
      headers: {
        "accept": "application/json",
        "origin": "https://luma.com",
        "referer": CALENDAR_URL,
        "user-agent": "Mozilla/5.0 WALLORA-Solana-Pulse/1.0"
      },
      signal: AbortSignal.timeout(9000)
    });
    if (!response.ok) throw new Error("Luma public calendar returned HTTP " + response.status + ".");
    const payload = await response.json();
    const entries = payload.entries || payload.data?.entries || payload.result?.entries || [];
    if (!Array.isArray(entries)) throw new Error("Luma returned an unexpected calendar response.");
    const now = Date.now();
    const events = entries.map(entry => {
      const event = entry.event || entry;
      const startAt = validDate(event.start_at || entry.start_at || event.startAt);
      const endAt = validDate(event.end_at || entry.end_at || event.endAt);
      const location = event.geo_address_info || event.location || {};
      const place = location.city_state || location.city || location.full_address || location.address || (event.location_type === "online" ? "Online" : "");
      const title = String(event.name || entry.name || "").trim();
      if (!title) return null;
      return {
        id: event.api_id || entry.api_id || null,
        title,
        category: category({ ...event, tags: entry.tags || event.tags || [] }),
        startAt,
        endAt,
        place,
        url: eventUrl(event),
        source: "Solana Foundation · Luma",
        sourceUrl: CALENDAR_URL
      };
    }).filter(e => e && (!e.startAt || new Date(e.startAt).getTime() >= now - 86400000))
      .sort((a,b) => (a.startAt ? new Date(a.startAt).getTime() : Number.MAX_SAFE_INTEGER) - (b.startAt ? new Date(b.startAt).getTime() : Number.MAX_SAFE_INTEGER));
    return res.status(200).json({
      success: true,
      source: CALENDAR_URL,
      checkedAt: new Date().toISOString(),
      count: events.length,
      events
    });
  } catch (error) {
    return res.status(502).json({
      success: false,
      error: error.message || "Unable to load the Solana Foundation event calendar.",
      source: CALENDAR_URL
    });
  }
};
