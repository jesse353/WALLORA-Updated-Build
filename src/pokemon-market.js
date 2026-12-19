const BASE = "https://api.pkmnprices.com/v1";
const TCGDEX_BASE = "https://api.tcgdex.net/v2/en";
const ROTATION_KEY = "system/pokemon-featured-rotation.json";
const DAILY_COUNT = 4;
const RECENT_DAYS = 7;
const CARD_POOL = [
  "Charizard", "Pikachu", "Umbreon", "Gengar", "Mewtwo", "Eevee", "Rayquaza", "Lugia",
  "Gardevoir", "Greninja", "Mew", "Lucario", "Dragonite", "Gyarados", "Snorlax",
  "Tyranitar", "Espeon", "Sylveon", "Blastoise", "Venusaur", "Arcanine", "Alakazam",
  "Lapras", "Vaporeon", "Jolteon", "Flareon", "Dragonair", "Psyduck", "Scizor",
  "Metagross", "Salamence", "Garchomp", "Darkrai", "Dialga", "Palkia", "Ho-Oh",
  "Celebi", "Jirachi", "Absol", "Zoroark", "Mimikyu", "Eternatus", "Togekiss"
];

function response(status, body, cache = "no-store") {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache }
  });
}
async function request(path, key) {
  const upstream = await fetch(BASE + path, {
    headers: { "X-API-Key": key, Accept: "application/json" }
  });
  const body = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const error = new Error(body.message || body.error || "Pokémon pricing provider returned an error");
    error.status = upstream.status;
    throw error;
  }
  return body;
}
async function tcgdex(path) {
  const upstream = await fetch(TCGDEX_BASE + path, { headers: { Accept: "application/json" } });
  const body = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const error = new Error("TCGdex card catalogue request failed.");
    error.status = upstream.status;
    throw error;
  }
  return body;
}
function firstPrice(prices) {
  if (!Array.isArray(prices)) return null;
  return prices.find(p => p && p.currency === "USD" && p.market_price != null)
    || prices.find(p => p && p.market_price != null) || null;
}
function tcgdexPrice(pricing) {
  if (!pricing) return null;
  const tcg = pricing.tcgplayer || {};
  const market = [tcg.normal && tcg.normal.marketPrice, tcg.holo && tcg.holo.marketPrice, tcg.reverse && tcg.reverse.marketPrice]
    .find(value => value != null && Number.isFinite(Number(value)));
  if (market != null) return { price: Number(market), currency: "USD", source: "TCGplayer via TCGdex" };
  const cm = pricing.cardmarket || {};
  const eur = [cm.trend, cm.avg, cm.low].find(value => value != null && Number.isFinite(Number(value)));
  return eur == null ? null : { price: Number(eur), currency: "EUR", source: "Cardmarket via TCGdex" };
}
function mapTcgDexCard(card, fallbackName) {
  const quote = tcgdexPrice(card.pricing);
  return {
    id: String(card.id || ""), type: "card", name: card.name || fallbackName || "Pokémon card",
    image: card.image ? (String(card.image).endsWith(".jpg") ? card.image : card.image + "/high.png") : null,
    set: card.set && card.set.name ? card.set.name : "",
    rarity: card.rarity || "", number: card.localId || "",
    price: quote ? quote.price : null, currency: quote ? quote.currency : "USD",
    source: quote ? quote.source : "TCGdex catalogue",
    condition: "Market reference", variant: "", updatedAt: card.updated || null
  };
}
async function tcgdexSearch(name, number) {
  const filter = number ? "localId=" + encodeURIComponent(normalizeCardNumber(number)) : "name=" + encodeURIComponent(name);
  const list = await tcgdex("/cards?" + filter + "&pagination:itemsPerPage=20&pagination:page=1");
  const records = Array.isArray(list) ? list : [];
  return Promise.all(records.slice(0, 20).map(async item => {
    try {
      const detail = await tcgdex("/cards/" + encodeURIComponent(item.id));
      return mapTcgDexCard(detail, item.name);
    } catch (_) {
      return mapTcgDexCard(item, item.name);
    }
  }));
}
async function pkmnpricesSearch(name, number, key) {
  const filter = number ? "number=" + encodeURIComponent(number) : "name=" + encodeURIComponent(name);
  const list = await request("/cards?" + filter + "&per_page=20&page=1", key);
  const records = Array.isArray(list.data) ? list.data : [];
  return Promise.all(records.map(async first => {
    if (!first || first.id == null) return null;
    try {
      const detail = await request("/cards/" + encodeURIComponent(first.id) + "?currency=usd", key);
      const price = firstPrice(detail.prices);
      return {
        id: String(detail.id), type: "card", name: detail.name || first.name || name,
        image: detail.image_url || first.image_url || null,
        set: detail.set && detail.set.name ? detail.set.name : "",
        rarity: detail.rarity || "", number: detail.number || "",
        price: price ? price.market_price : null, currency: price ? price.currency : "USD",
        source: price ? price.source : "PkmnPrices", condition: price ? price.condition : "Near Mint",
        variant: price ? price.variant : "", updatedAt: price ? price.created_at : null
      };
    } catch (_) { return null; }
  })).then(items => items.filter(Boolean));
}
async function featuredCard(name, key) {
  if (key) {
    try {
      const list = await request("/cards?name=" + encodeURIComponent(name) + "&per_page=1&page=1", key);
      const first = Array.isArray(list.data) ? list.data[0] : null;
      if (first && first.id != null) {
        const detail = await request("/cards/" + encodeURIComponent(first.id) + "?currency=usd", key);
        const price = firstPrice(detail.prices);
        return {
          id: String(detail.id), type: "card", name: detail.name || first.name || name,
          image: detail.image_url || first.image_url || null,
          set: detail.set && detail.set.name ? detail.set.name : "",
          rarity: detail.rarity || "", number: detail.number || "",
          price: price ? price.market_price : null, currency: price ? price.currency : "USD",
          source: price ? price.source : "PkmnPrices", condition: price ? price.condition : "Near Mint",
          variant: price ? price.variant : "", updatedAt: price ? price.created_at : null
        };
      }
    } catch (_) {}
  }
  const fallback = await tcgdexSearch(name, "");
  return fallback[0] || null;
}
export function normalizeCardNumber(value) {
  const first = String(value || "").trim().split("/")[0].trim();
  const prefixed = first.match(/^[A-Za-z]{2,5}\\s+(\\d+)$/);
  return (prefixed ? prefixed[1] : first).replace(/\\s+/g, "");
}
function lagosDateKey(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(value);
  const part = type => parts.find(item => item.type === type).value;
  return part("year") + "-" + part("month") + "-" + part("day");
}
function dateDistance(a, b) {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}
function seededRandom(seedText) {
  let seed = 2166136261;
  for (let i = 0; i < seedText.length; i++) seed = Math.imul(seed ^ seedText.charCodeAt(i), 16777619);
  return () => {
    seed += 0x6D2B79F5;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeRotation(date, previousHistory) {
  const recent = previousHistory.filter(entry => dateDistance(entry.date, date) >= 1 && dateDistance(entry.date, date) <= RECENT_DAYS);
  const excluded = new Set(recent.flatMap(entry => Array.isArray(entry.names) ? entry.names : []));
  let available = CARD_POOL.filter(name => !excluded.has(name));
  if (available.length < DAILY_COUNT) available = CARD_POOL.slice();
  const random = seededRandom(date + "|" + recent.map(entry => entry.names.join(",")).join("|"));
  for (let i = available.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [available[i], available[j]] = [available[j], available[i]];
  }
  return available.slice(0, DAILY_COUNT);
}
async function readRotation(env) {
  if (!env.WALLORA_MEDIA) return null;
  const object = await env.WALLORA_MEDIA.get(ROTATION_KEY);
  if (!object) return null;
  try { return await object.json(); } catch (_) { return null; }
}
async function ensureDailyRotation(env, now = new Date()) {
  const date = lagosDateKey(now);
  const saved = await readRotation(env);
  if (saved && saved.date === date && Array.isArray(saved.names) && saved.names.length === DAILY_COUNT) return saved;
  const history = saved && Array.isArray(saved.history) ? saved.history : [];
  const names = makeRotation(date, history);
  const nextHistory = history
    .filter(entry => entry && entry.date && dateDistance(entry.date, date) >= 1 && dateDistance(entry.date, date) <= RECENT_DAYS)
    .concat([{ date, names }]);
  const rotation = { date, names, history: nextHistory, updatedAt: now.toISOString(), timeZone: "Africa/Lagos" };
  if (env.WALLORA_MEDIA) {
    await env.WALLORA_MEDIA.put(ROTATION_KEY, JSON.stringify(rotation), {
      httpMetadata: { contentType: "application/json", cacheControl: "no-store" }
    });
  }
  return rotation;
}
export async function runPokemonFeaturedRotation(env, now = new Date()) {
  const rotation = await ensureDailyRotation(env, now);
  return { date: rotation.date, featured: rotation.names, persistence: env.WALLORA_MEDIA ? "r2" : "date-seeded" };
}
async function fetchSealedProducts(key) {
  if (!key) throw new Error("Pokémon TCG API key is not configured.");
  const base = "https://api.pokemontcgapi.com/v1";
  const upstream = await fetch(base + "/sealed?include=index&limit=50&orderBy=-last_price_at", {
    headers: { "X-Api-Key": key, Accept: "application/json" }
  });
  const payload = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const error = new Error(payload.error && payload.error.message || "Pokémon TCG API sealed catalogue request failed.");
    error.status = upstream.status;
    throw error;
  }
  const products = Array.isArray(payload.data) ? payload.data : [];
  const selected = products.filter(product => product && product.id && product.name).slice(0, 8);
  return Promise.all(selected.map(async product => {
    let quote = null;
    try {
      const priceResponse = await fetch(base + "/sealed/" + encodeURIComponent(product.id) + "/prices", {
        headers: { "X-Api-Key": key, Accept: "application/json" }
      });
      const pricePayload = await priceResponse.json().catch(() => ({}));
      if (priceResponse.ok) {
        const quotes = pricePayload.data && Array.isArray(pricePayload.data.quotes) ? pricePayload.data.quotes : [];
        const valid = quotes.filter(item => item && Number.isFinite(Number(item.amount)));
        quote = valid.find(item => item.currency === "USD" && item.variant === "MARKET")
          || valid.find(item => item.currency === "USD" && item.variant === "LOW")
          || valid.find(item => item.currency === "USD")
          || valid.find(item => item.currency === "EUR" && item.variant === "MARKET")
          || valid.find(item => item.currency === "EUR" && item.variant === "LOW")
          || valid.find(item => item.currency === "EUR") || valid[0] || null;
      }
    } catch (_) {}
    const price = quote ? Number(quote.amount) : (product.index_eur == null ? null : Number(product.index_eur));
    return {
      id: String(product.id), type: "sealed", name: product.name, image: product.image_url || null,
      set: product.set_name || product.kind || "Sealed Pokémon product",
      price: Number.isFinite(price) ? price : null,
      currency: quote ? quote.currency : "EUR",
      source: quote ? (quote.provenance || quote.source || "Pokémon TCG API") : (price != null ? "Pokémon TCG API index" : "Pokémon TCG API"),
      condition: "Sealed", variant: quote ? (quote.variant || "") : "INDEX",
      updatedAt: quote ? quote.as_of : (product.last_price_at || product.updated_at || null),
      productUrl: null, kind: product.kind || null,
      packCount: product.pack_count == null ? null : product.pack_count
    };
  }));
}
export async function handlePokemonMarket(request, env) {
  if (request.method !== "GET") return response(405, { error: "Method not allowed" });
  const url = new URL(request.url);
  const kind = String(url.searchParams.get("kind") || "featured");
  const key = String(env.PKMNPRICES_API_KEY || "");
  const sealedKey = String(env.POKEMON_TCG_API_KEY || "");
  const cache = "public, max-age=300, stale-while-revalidate=300";
  try {
    if (kind === "featured") {
      const rotation = await ensureDailyRotation(env);
      const [cardsResult, sealedResult] = await Promise.allSettled([
        Promise.all(rotation.names.map(name => featuredCard(name, key).catch(() => null))),
        fetchSealedProducts(sealedKey)
      ]);
      const cards = cardsResult.status === "fulfilled" ? cardsResult.value.filter(Boolean) : [];
      const sealed = sealedResult.status === "fulfilled" ? sealedResult.value : [];
      return response(200, {
        items: [...cards, ...sealed], cardsSetupRequired: !key,
        sealedUnavailable: sealedResult.status === "rejected",
        sealedError: sealedResult.status === "rejected" ? "Sealed products are temporarily unavailable. Please try again shortly." : "",
        featuredNames: rotation.names, rotationDate: rotation.date,
        rotationTimeZone: "Africa/Lagos", rotationPersistence: env.WALLORA_MEDIA ? "r2" : "date-seeded",
        updatedAt: new Date().toISOString(), refresh: "featured cards rotate daily at midnight Africa/Lagos; prices refresh on request",
        sources: ["PkmnPrices", "TCGdex", "Pokémon TCG API"],
        note: "Featured cards rotate daily and are shared across visitors. Search still covers the wider card catalogue. PkmnPrices supplies market pricing where available; TCGdex supplies catalogue details and fallback pricing. Sealed products use Pokémon TCG API."
      }, cache);
    }
    if (kind === "search") {
      const name = String(url.searchParams.get("name") || "").trim().slice(0, 60);
      const number = String(url.searchParams.get("number") || "").trim().slice(0, 12);
      if (!name && !number) return response(400, { error: "Enter a Pokémon or trading-card name or card number to search." });
      let items = [];
      let priceProviderFailed = false;
      if (key) {
        try { items = await pkmnpricesSearch(name, number, key); }
        catch (_) { priceProviderFailed = true; }
      }
      if (!items.length) {
        try { items = await tcgdexSearch(name, number); }
        catch (_) {
          if (!key) return response(502, { error: "The Pokémon card catalogue is temporarily unavailable. Please try again." });
        }
      }
      return response(200, {
        query: name || number, items, updatedAt: new Date().toISOString(),
        sources: items.some(item => String(item.source || "").includes("PkmnPrices")) ? ["PkmnPrices", "TCGdex"] : ["TCGdex"],
        priceProviderFallback: priceProviderFailed || !key,
        note: "Searches the TCGdex catalogue across card sets. PkmnPrices is preferred for market prices; TCGdex pricing is shown when available and may be less current."
      }, cache);
    }
    if (kind === "history") {
      const id = String(url.searchParams.get("id") || "");
      if (!key) return response(503, { error: "Historical card prices require the PkmnPrices API key." });
      if (!/^\d+$/.test(id)) return response(400, { error: "A valid PkmnPrices item ID is required." });
      const allowedPeriods = ["7d", "30d", "90d", "180d", "365d"];
      const period = allowedPeriods.includes(String(url.searchParams.get("period"))) ? String(url.searchParams.get("period")) : "30d";
      const data = await request("/cards/" + encodeURIComponent(id) + "/prices/history?currency=usd&period=" + period + "&limit=365", key);
      return response(200, { data: Array.isArray(data.data) ? data.data : [], period }, cache);
    }
    return response(400, { error: "Unsupported request." });
  } catch (error) {
    const status = error.status === 401 || error.status === 403 ? 502 : (error.status || 502);
    return response(status, {
      error: status === 502
        ? "The Pokémon pricing provider could not return data. Check the API key and provider availability."
        : "Could not load Pokémon market data."
    });
  }
}
