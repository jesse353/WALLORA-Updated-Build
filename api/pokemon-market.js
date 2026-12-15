const BASE = "https://api.pkmnprices.com/v1";
const CARD_NAMES = ["Charizard", "Pikachu", "Umbreon", "Gengar"];
const SEALED_NAMES = ["Booster Box", "Elite Trainer Box"];

function json(res, status, body) {
  return res.status(status).setHeader("Cache-Control", status >= 400 ? "no-store" : "s-maxage=21600, stale-while-revalidate=43200").json(body);
}
async function request(path, key) {
  const response = await fetch(BASE + path, {
    headers: { "X-API-Key": key, Accept: "application/json" }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.message || body.error || "Pokémon pricing provider returned an error");
    error.status = response.status;
    throw error;
  }
  return body;
}
function firstPrice(prices) {
  if (!Array.isArray(prices)) return null;
  return prices.find(p => p && p.currency === "USD" && p.market_price != null)
    || prices.find(p => p && p.market_price != null)
    || null;
}
async function featured(kind, name, key) {
  const list = await request(`/${kind}?name=${encodeURIComponent(name)}&per_page=1&page=1`, key);
  const first = Array.isArray(list.data) ? list.data[0] : null;
  if (!first || first.id == null) return null;
  const detail = await request(`/${kind}/${encodeURIComponent(first.id)}?currency=usd`, key);
  const price = firstPrice(detail.prices);
  return {
    id: String(detail.id),
    type: kind === "cards" ? "card" : "sealed",
    name: detail.name || first.name || name,
    image: detail.image_url || first.image_url || null,
    set: detail.set && detail.set.name ? detail.set.name : "",
    rarity: detail.rarity || "",
    number: detail.number || "",
    price: price ? price.market_price : null,
    currency: price ? price.currency : "USD",
    source: price ? price.source : "TCGplayer",
    condition: price ? price.condition : (kind === "sealed" ? "Unopened" : "Near Mint"),
    variant: price ? price.variant : "",
    updatedAt: price ? price.created_at : null
  };
}
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });
  const key = process.env.PKMNPRICES_API_KEY;
  if (!key) return json(res, 503, {
    setupRequired: true,
    error: "Pokémon market pricing is not connected yet.",
    requiredEnv: "PKMNPRICES_API_KEY"
  });

  const kind = String(req.query.kind || "featured");
  try {
    if (kind === "featured") {
      const [cards, sealed] = await Promise.all([
        Promise.all(CARD_NAMES.map(name => featured("cards", name, key).catch(() => null))),
        Promise.all(SEALED_NAMES.map(name => featured("sealed", name, key).catch(() => null)))
      ]);
      return json(res, 200, {
        items: [...cards, ...sealed].filter(Boolean),
        updatedAt: new Date().toISOString(),
        refresh: "daily",
        sources: ["TCGplayer"],
        note: "Market prices are provider-supplied daily data, not live quotes."
      });
    }
    if (kind === "history") {
      const type = req.query.type === "sealed" ? "sealed" : "cards";
      const id = String(req.query.id || "");
      if (!/^\d+$/.test(id)) return json(res, 400, { error: "A valid item ID is required." });
      const period = ["7d", "30d", "90d", "180d", "365d"].includes(String(req.query.period)) ? String(req.query.period) : "30d";
      const data = await request(`/${type}/${encodeURIComponent(id)}/prices/history?currency=usd&period=${period}&limit=365`, key);
      return json(res, 200, { data: Array.isArray(data.data) ? data.data : [], period });
    }
    return json(res, 400, { error: "Unsupported request." });
  } catch (error) {
    const status = error.status === 401 || error.status === 403 ? 502 : (error.status || 502);
    return json(res, status, {
      error: status === 502
        ? "The Pokémon pricing provider could not return data. Check the API key and plan."
        : "Could not load Pokémon market data."
    });
  }
};
