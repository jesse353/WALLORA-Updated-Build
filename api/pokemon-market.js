const BASE = "https://api.pkmnprices.com/v1";
const SEALED_BASE = "https://worththerip.com";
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
async function fetchSealedProducts() {
  // Worth the Rip publishes public JSON snapshots; no API key or account is required.
  // Its feed refreshes about every two hours, so cache our normalized response for the same interval.
  const [snapshotResponse, pricesResponse] = await Promise.all([
    fetch(SEALED_BASE + "/ev-snapshot.json", { headers: { Accept: "application/json" } }),
    fetch(SEALED_BASE + "/sealed-prices.json", { headers: { Accept: "application/json" } })
  ]);
  if (!snapshotResponse.ok || !pricesResponse.ok) {
    throw new Error("Worth the Rip sealed-product feed is unavailable.");
  }
  const [snapshot, priceIndex] = await Promise.all([
    snapshotResponse.json(),
    pricesResponse.json()
  ]);
  const results = snapshot && snapshot.results && typeof snapshot.results === "object" ? snapshot.results : {};
  const sets = priceIndex && priceIndex.sets && typeof priceIndex.sets === "object" ? priceIndex.sets : {};
  const items = [];
  for (const [setKey, set] of Object.entries(results)) {
    if (!set || String(set.game || "").toLowerCase() !== "pokemon") continue;
    const priceSet = sets[setKey] && sets[setKey].products ? sets[setKey].products : {};
    const products = set.products && typeof set.products === "object" ? set.products : {};
    for (const [productKey, product] of Object.entries(products)) {
      const priceProduct = priceSet[productKey] || {};
      const price = Number(priceProduct.marketPrice != null ? priceProduct.marketPrice : product && product.sealedPrice);
      if (!product || !product.name || !Number.isFinite(price) || price <= 0) continue;
      items.push({
        id: "worththerip:" + setKey + ":" + productKey,
        type: "sealed",
        name: priceProduct.name || product.name,
        image: null,
        set: set.name || "Pokémon sealed product",
        price,
        currency: "USD",
        source: "TCGplayer via Worth the Rip",
        condition: "Sealed",
        variant: productKey,
        updatedAt: priceIndex.fetchedAt || snapshot.fetchedAt || priceIndex.sourceLastUpdated || null,
        productUrl: priceProduct.url || null,
        ev: Number.isFinite(Number(product.ev)) ? Number(product.ev) : null,
        evPerPack: Number.isFinite(Number(product.evPerPack)) ? Number(product.evPerPack) : null,
        marginPct: Number.isFinite(Number(product.marginPct)) ? Number(product.marginPct) : null
      });
    }
  }
  if (!items.length) throw new Error("Worth the Rip returned no priced Pokémon sealed products.");
  return items.slice(0, 60);
}
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });
  const kind = String(req.query.kind || "featured");
  const key = process.env.PKMNPRICES_API_KEY;
  const sealedKey = process.env.POKEMON_TCG_API_KEY;
  try {
    if (kind === "featured") {
      const [cardsResult, sealedResult] = await Promise.allSettled([key ? Promise.all(CARD_NAMES.map(name => featuredCard(name, key).catch(() => null))) : Promise.resolve([]), fetchSealedProducts()]);
      const cards = cardsResult.status === "fulfilled" ? cardsResult.value.filter(Boolean) : [];
      const sealed = sealedResult.status === "fulfilled" ? sealedResult.value : [];
      return json(res, 200, { items: [...cards, ...sealed], cardsSetupRequired: !key, sealedUnavailable: sealedResult.status === "rejected", sealedError: sealedResult.status === "rejected" ? "Sealed products are temporarily unavailable. Please try again shortly." : "", updatedAt: new Date().toISOString(), refresh: "about every 2 hours", sources: ["PkmnPrices", "TCGdex", "Worth the Rip"], note: "Trading-card prices use PkmnPrices and TCGdex. Pokémon sealed-product market prices come from Worth the Rip (TCGplayer market snapshots), refreshed about every two hours." });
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
      if (type === "sealed") return json(res, 501, { error: "Historical sealed-product price history is not provided by Worth the Rip." });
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
