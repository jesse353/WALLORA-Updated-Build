const BASE = "https://api.pkmnprices.com/v1";
const SEALED_BASE = "https://api.pokemontcgapi.com/v1";
const CARD_NAMES = ["Charizard", "Pikachu", "Umbreon", "Gengar"];

function json(res, status, body) {
  const cache = status >= 400 ? "no-store" : "s-maxage=7200, stale-while-revalidate=14400";
  return res.status(status).setHeader("Cache-Control", cache).json(body);
}
async function request(path, key) {
  const response = await fetch(BASE + path, { headers: { "X-API-Key": key, Accept: "application/json" } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(body.message || body.error || "Pokémon pricing provider returned an error"); error.status = response.status; throw error; }
  return body;
}
function firstPrice(prices) {
  if (!Array.isArray(prices)) return null;
  return prices.find(p => p && p.currency === "USD" && p.market_price != null) || prices.find(p => p && p.market_price != null) || null;
}
async function featuredCard(name, key) {
  const list = await request("/cards?name=" + encodeURIComponent(name) + "&per_page=1&page=1", key);
  const first = Array.isArray(list.data) ? list.data[0] : null;
  if (!first || first.id == null) return null;
  const detail = await request("/cards/" + encodeURIComponent(first.id) + "?currency=usd", key);
  const price = firstPrice(detail.prices);
  return { id: String(detail.id), type: "card", name: detail.name || first.name || name, image: detail.image_url || first.image_url || null, set: detail.set && detail.set.name ? detail.set.name : "", rarity: detail.rarity || "", number: detail.number || "", price: price ? price.market_price : null, currency: price ? price.currency : "USD", source: price ? price.source : "TCGplayer", condition: price ? price.condition : "Near Mint", variant: price ? price.variant : "", updatedAt: price ? price.created_at : null };
}
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });
  const kind = String(req.query.kind || "featured");
  const key = process.env.PKMNPRICES_API_KEY;
  try {
    if (kind === "featured") {
      const cards = key ? await Promise.all(CARD_NAMES.map(name => featuredCard(name, key).catch(() => null))) : [];
      return json(res, 200, { items: cards.filter(Boolean), cardsSetupRequired: !key, sealedUnavailable: true, sealedError: "Sealed-product market data is not available from the current no-key catalogue provider.", updatedAt: new Date().toISOString(), refresh: "about every 2 hours", sources: ["PkmnPrices"], note: "Trading-card prices use PkmnPrices. Sealed-product pricing is not included because the available sealed feed requires a separate credential." });
    }
    if (kind === "search") {
      const name = String(req.query.name || "").trim().slice(0, 60);
      const number = String(req.query.number || "").trim().slice(0, 12);
      if (!name && !number) return json(res, 400, { error: "Enter a Pokémon or trading-card name or card number to search." });
      if (!key) return json(res, 503, { setupRequired: true, error: "Trading-card pricing needs the PkmnPrices API key." });
      const filter = number ? "number=" + encodeURIComponent(number) : "name=" + encodeURIComponent(name);
      const list = await request("/cards?" + filter + "&per_page=20&page=1", key);
      const records = Array.isArray(list.data) ? list.data : [];
      const details = await Promise.all(records.map(async first => {
        if (!first || first.id == null) return null;
        try {
          const detail = await request("/cards/" + encodeURIComponent(first.id) + "?currency=usd", key);
          const price = firstPrice(detail.prices);
          return { id: String(detail.id), type: "card", name: detail.name || first.name || name, image: detail.image_url || first.image_url || null, set: detail.set && detail.set.name ? detail.set.name : "", rarity: detail.rarity || "", number: detail.number || "", price: price ? price.market_price : null, currency: price ? price.currency : "USD", source: price ? price.source : "TCGplayer", condition: price ? price.condition : "Near Mint", variant: price ? price.variant : "", updatedAt: price ? price.created_at : null };
        } catch (error) { return null; }
      }));
      return json(res, 200, { query: name || number, items: details.filter(Boolean), updatedAt: new Date().toISOString(), note: "Searches the provider card catalogue across sets, not only WALLORA featured cards. Market prices are provider-supplied daily data, not live quotes." });
    }
    if (kind === "history") {
      const type = req.query.type === "sealed" ? "sealed" : "cards";
      const id = String(req.query.id || "");
      if (type === "sealed") return json(res, 501, { error: "Historical sealed-product prices are not currently available from Pokémon TCG API." });
      if (!key) return json(res, 503, { error: "Trading-card price history requires the PkmnPrices API key." });
      if (!/^\d+$/.test(id)) return json(res, 400, { error: "A valid item ID is required." });
      const period = ["7d", "30d", "90d", "180d", "365d"].includes(String(req.query.period)) ? String(req.query.period) : "30d";
      const data = await request("/cards/" + encodeURIComponent(id) + "/prices/history?currency=usd&period=" + period + "&limit=365", key);
      return json(res, 200, { data: Array.isArray(data.data) ? data.data : [], period });
    }
    return json(res, 400, { error: "Unsupported request." });
  } catch (error) {
    const status = error.status === 401 || error.status === 403 ? 502 : (error.status || 502);
    return json(res, status, { error: status === 502 ? "The Pokémon pricing provider could not return data. Check the API key and provider availability." : "Could not load Pokémon market data." });
  }
}
