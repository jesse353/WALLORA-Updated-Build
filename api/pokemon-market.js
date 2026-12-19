const BASE = "https://api.pkmnprices.com/v1";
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

const TCGDEX_BASE = "https://api.tcgdex.net/v2/en";
async function tcgdex(path) {
  const response = await fetch(TCGDEX_BASE + path, { headers: { Accept: "application/json" } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("TCGdex card catalogue request failed.");
  return body;
}
function tcgdexPrice(pricing) {
  if (!pricing) return null;
  const tcg = pricing.tcgplayer || {};
  const usd = [tcg.normal && tcg.normal.marketPrice, tcg.holo && tcg.holo.marketPrice, tcg.reverse && tcg.reverse.marketPrice]
    .find(value => value != null && Number.isFinite(Number(value)));
  if (usd != null) return { price: Number(usd), currency: "USD", source: "TCGplayer via TCGdex" };
  const cm = pricing.cardmarket || {};
  const eur = [cm.trend, cm.avg, cm.low].find(value => value != null && Number.isFinite(Number(value)));
  return eur == null ? null : { price: Number(eur), currency: "EUR", source: "Cardmarket via TCGdex" };
}
function mapTcgDexCard(card, fallbackName) {
  const quote = tcgdexPrice(card.pricing);
  return {
    id: String(card.id || ""), type: "card", name: card.name || fallbackName || "Pokémon card",
    image: card.image ? (String(card.image).endsWith(".jpg") ? card.image : card.image + "/high.png") : null,
    set: card.set && card.set.name ? card.set.name : "", rarity: card.rarity || "",
    number: card.localId || "", price: quote ? quote.price : null,
    currency: quote ? quote.currency : "USD", source: quote ? quote.source : "TCGdex catalogue",
    condition: "Market reference", variant: "", updatedAt: card.updated || null
  };
}
function normalizeCardNumber(value) {
  const first = String(value || "").trim().split("/")[0].trim();
  const prefixed = first.match(/^[A-Za-z]{2,5}\\s+(\\d+)$/);
  return (prefixed ? prefixed[1] : first).replace(/\\s+/g, "");
}
async function tcgdexSearch(name, number) {
  const filter = number ? "localId=" + encodeURIComponent(normalizeCardNumber(number)) : "name=" + encodeURIComponent(name);
  const list = await tcgdex("/cards?" + filter + "&pagination:itemsPerPage=20&pagination:page=1");
  const records = Array.isArray(list) ? list : [];
  return Promise.all(records.slice(0, 20).map(async item => {
    try { return mapTcgDexCard(await tcgdex("/cards/" + encodeURIComponent(item.id)), item.name); }
    catch (_) { return mapTcgDexCard(item, item.name); }
  }));
}

function firstPrice(prices) {
  if (!Array.isArray(prices)) return null;
  return prices.find(p => p && p.currency === "USD" && p.market_price != null) || prices.find(p => p && p.market_price != null) || null;
}
async function featuredCard(name, key) {
  if (key) {
    try {
      const list = await request("/cards?name=" + encodeURIComponent(name) + "&per_page=1&page=1", key);
      const first = Array.isArray(list.data) ? list.data[0] : null;
      if (first && first.id != null) {
        const detail = await request("/cards/" + encodeURIComponent(first.id) + "?currency=usd", key);
        const price = firstPrice(detail.prices);
        return { id: String(detail.id), type: "card", name: detail.name || first.name || name, image: detail.image_url || first.image_url || null, set: detail.set && detail.set.name ? detail.set.name : "", rarity: detail.rarity || "", number: detail.number || "", price: price ? price.market_price : null, currency: price ? price.currency : "USD", source: price ? price.source : "PkmnPrices", condition: price ? price.condition : "Near Mint", variant: price ? price.variant : "", updatedAt: price ? price.created_at : null };
      }
    } catch (_) {}
  }
  const fallback = await tcgdexSearch(name, "");
  return fallback[0] || null;
}
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });
  const kind = String(req.query.kind || "featured");
  const key = process.env.PKMNPRICES_API_KEY;
  try {
    if (kind === "featured") {
      const cards = await Promise.all(CARD_NAMES.map(name => featuredCard(name, key).catch(() => null)));
      return json(res, 200, { items: cards.filter(Boolean), cardsSetupRequired: false, sealedUnavailable: true, sealedError: "Sealed-product market data is not available from the current no-key catalogue provider.", updatedAt: new Date().toISOString(), refresh: "about every 2 hours", sources: ["PkmnPrices", "TCGdex"], note: "PkmnPrices supplies market pricing where available; TCGdex supplies catalogue details and no-key fallback pricing. Sealed-product pricing is not included because the available sealed feed requires a separate credential." });
    }
    if (kind === "search") {
      const name = String(req.query.name || "").trim().slice(0, 60);
      const number = String(req.query.number || "").trim().slice(0, 12);
      if (!name && !number) return json(res, 400, { error: "Enter a Pokémon or trading-card name or card number to search." });
      let details = [];
      if (key) {
        try {
          const filter = number ? "number=" + encodeURIComponent(number) : "name=" + encodeURIComponent(name);
          const list = await request("/cards?" + filter + "&per_page=20&page=1", key);
          const records = Array.isArray(list.data) ? list.data : [];
          details = (await Promise.all(records.map(async first => {
            if (!first || first.id == null) return null;
            try {
              const detail = await request("/cards/" + encodeURIComponent(first.id) + "?currency=usd", key);
              const price = firstPrice(detail.prices);
              return { id: String(detail.id), type: "card", name: detail.name || first.name || name, image: detail.image_url || first.image_url || null, set: detail.set && detail.set.name ? detail.set.name : "", rarity: detail.rarity || "", number: detail.number || "", price: price ? price.market_price : null, currency: price ? price.currency : "USD", source: price ? price.source : "PkmnPrices", condition: price ? price.condition : "Near Mint", variant: price ? price.variant : "", updatedAt: price ? price.created_at : null };
            } catch (_) { return null; }
          }))).filter(Boolean);
        } catch (_) {}
      }
      if (!details.length) details = await tcgdexSearch(name, number);
      return json(res, 200, { query: name || number, items: details, updatedAt: new Date().toISOString(), sources: details.some(item => String(item.source || "").includes("PkmnPrices")) ? ["PkmnPrices", "TCGdex"] : ["TCGdex"], priceProviderFallback: !key || !details.some(item => String(item.source || "").includes("PkmnPrices")), note: "Searches the TCGdex catalogue across sets. PkmnPrices is preferred for market prices; TCGdex pricing is shown when available and may be less current." });
    }
    if (kind === "history") {
      const type = req.query.type === "sealed" ? "sealed" : "cards";
      const id = String(req.query.id || "");
      if (type === "sealed") return json(res, 501, { error: "Historical sealed-product prices are not currently available." });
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
