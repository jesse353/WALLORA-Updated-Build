const BASE = "https://api.pkmnprices.com/v1";
const WORTH_THE_RIP = "https://worththerip.com/ev-snapshot.json";
const WORTH_THE_RIP_FALLBACK = "https://worththerip.com/sealed-prices.json";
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
function worthTheRipItems(snapshot) {
  const results = snapshot && [snapshot.results, snapshot.sets, snapshot.data].find(value => value && typeof value === "object") || {};
  const items = [];
  for (const [setKey, set] of Object.entries(results)) {
    const game = String(set && set.game || "").toLowerCase().replace(/[^a-z]/g, "");
    if (!game.includes("pokemon")) continue;
    const products = set && set.products && typeof set.products === "object" ? set.products : {};
    for (const [productKey, product] of Object.entries(products)) {
      const rawPrice = product && (product.sealedPrice ?? product.price ?? product.marketPrice ?? product.market_price);
      const price = Number(rawPrice);
      if (!product || rawPrice == null || !Number.isFinite(price) || price <= 0) continue;
      items.push({ id: "wtr:" + setKey + ":" + productKey, type: "sealed", name: product.name || String(productKey).replace(/-/g, " "), image: product.image || product.imageUrl || null, set: set.name || set.displayName || setKey, price, currency: "USD", source: "TCGplayer via Worth the Rip", condition: "Sealed", variant: "", updatedAt: snapshot.updatedAt || snapshot.generatedAt || snapshot.updated_at || null, productUrl: product.url || product.productUrl || null, expectedValue: Number.isFinite(Number(product.ev)) ? Number(product.ev) : null, evPerPack: Number.isFinite(Number(product.evPerPack)) ? Number(product.evPerPack) : null });
    }
  }
  return items.sort((a, b) => a.name.localeCompare(b.name));
}
async function fetchWorthTheRipEndpoint(url) {
  const response = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store" });
  if (!response.ok) throw new Error("Worth the Rip returned HTTP " + response.status);
  return response.json();
}
async function fetchWorthTheRip() {
  let primaryError = null;
  try {
    const snapshot = await fetchWorthTheRipEndpoint(WORTH_THE_RIP);
    const items = worthTheRipItems(snapshot);
    if (items.length) return items;
    primaryError = new Error("Worth the Rip EV snapshot contained no matching Pokémon sealed products.");
  } catch (error) { primaryError = error; }
  try {
    const fallback = await fetchWorthTheRipEndpoint(WORTH_THE_RIP_FALLBACK);
    const items = worthTheRipItems(fallback);
    if (items.length) return items;
    throw new Error("Worth the Rip sealed-price snapshot contained no matching Pokémon products.");
  } catch (fallbackError) {
    const error = new Error("Worth the Rip sealed feeds are currently unavailable.");
    error.cause = { primary: primaryError && primaryError.message, fallback: fallbackError && fallbackError.message };
    throw error;
  }
}
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });
  const kind = String(req.query.kind || "featured");
  const key = process.env.PKMNPRICES_API_KEY;
  try {
    if (kind === "featured") {
      const [cardsResult, sealedResult] = await Promise.allSettled([key ? Promise.all(CARD_NAMES.map(name => featuredCard(name, key).catch(() => null))) : Promise.resolve([]), fetchWorthTheRip()]);
      const cards = cardsResult.status === "fulfilled" ? cardsResult.value.filter(Boolean) : [];
      const sealed = sealedResult.status === "fulfilled" ? sealedResult.value : [];
      return json(res, 200, { items: [...cards, ...sealed], cardsSetupRequired: !key, sealedUnavailable: sealedResult.status === "rejected", sealedError: sealedResult.status === "rejected" ? "Worth the Rip sealed-product feed is temporarily unavailable." : "", updatedAt: new Date().toISOString(), refresh: "about every 2 hours", sources: ["PkmnPrices", "Worth the Rip", "TCGplayer"], note: "Trading-card prices use PkmnPrices. Sealed-product market snapshots come from Worth the Rip and refresh about every two hours." });
    }
    if (kind === "search") {
      const name = String(req.query.name || "").trim().slice(0, 60);
      if (!name) return json(res, 400, { error: "Enter a Pokémon name to search." });
      if (!key) return json(res, 503, { setupRequired: true, error: "Trading-card pricing needs the PkmnPrices API key." });
      const list = await request("/cards?name=" + encodeURIComponent(name) + "&per_page=5&page=1", key);
      const records = Array.isArray(list.data) ? list.data : [];
      const details = await Promise.all(records.map(async first => {
        if (!first || first.id == null) return null;
        try {
          const detail = await request("/cards/" + encodeURIComponent(first.id) + "?currency=usd", key);
          const price = firstPrice(detail.prices);
          return { id: String(detail.id), type: "card", name: detail.name || first.name || name, image: detail.image_url || first.image_url || null, set: detail.set && detail.set.name ? detail.set.name : "", rarity: detail.rarity || "", number: detail.number || "", price: price ? price.market_price : null, currency: price ? price.currency : "USD", source: price ? price.source : "TCGplayer", condition: price ? price.condition : "Near Mint", variant: price ? price.variant : "", updatedAt: price ? price.created_at : null };
        } catch (error) { return null; }
      }));
      return json(res, 200, { query: name, items: details.filter(Boolean), updatedAt: new Date().toISOString(), note: "Market prices are provider-supplied daily data, not live quotes." });
    }
    if (kind === "history") {
      const type = req.query.type === "sealed" ? "sealed" : "cards";
      const id = String(req.query.id || "");
      if (type === "sealed") return json(res, 501, { error: "Historical prices are not provided by Worth the Rip. Sealed prices are current market snapshots refreshed about every two hours." });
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
