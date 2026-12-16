const BASE = "https://api.pkmnprices.com/v1";
const SEALED_BASE = "https://api.pokemontcgapi.com/v1";
const CARD_NAMES = ["Charizard", "Pikachu", "Umbreon", "Gengar"];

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
function firstPrice(prices) {
  if (!Array.isArray(prices)) return null;
  return prices.find(p => p && p.currency === "USD" && p.market_price != null)
    || prices.find(p => p && p.market_price != null) || null;
}
async function featuredCard(name, key) {
  const list = await request("/cards?name=" + encodeURIComponent(name) + "&per_page=1&page=1", key);
  const first = Array.isArray(list.data) ? list.data[0] : null;
  if (!first || first.id == null) return null;
  const detail = await request("/cards/" + encodeURIComponent(first.id) + "?currency=usd", key);
  const price = firstPrice(detail.prices);
  return {
    id: String(detail.id), type: "card", name: detail.name || first.name || name,
    image: detail.image_url || first.image_url || null,
    set: detail.set && detail.set.name ? detail.set.name : "",
    rarity: detail.rarity || "", number: detail.number || "",
    price: price ? price.market_price : null, currency: price ? price.currency : "USD",
    source: price ? price.source : "TCGplayer",
    condition: price ? price.condition : "Near Mint",
    variant: price ? price.variant : "", updatedAt: price ? price.created_at : null
  };
}
async function fetchSealedProducts(key) {
  if (!key) throw new Error("Pokémon TCG API key is not configured.");
  const upstream = await fetch(SEALED_BASE + "/sealed?include=index&limit=50&orderBy=-last_price_at", {
    headers: { "X-Api-Key": key, Accept: "application/json" }
  });
  const payload = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const error = new Error(payload.error && payload.error.message || "Pokémon TCG API sealed catalogue request failed.");
    error.status = upstream.status;
    throw error;
  }
  const products = Array.isArray(payload.data) ? payload.data : [];
  const selected = products.filter(p => p && p.id && p.name).slice(0, 8);
  return Promise.all(selected.map(async product => {
    let quote = null;
    try {
      const priceResponse = await fetch(SEALED_BASE + "/sealed/" + encodeURIComponent(product.id) + "/prices", {
        headers: { "X-Api-Key": key, Accept: "application/json" }
      });
      const pricePayload = await priceResponse.json().catch(() => ({}));
      if (priceResponse.ok) {
        const quotes = pricePayload.data && Array.isArray(pricePayload.data.quotes) ? pricePayload.data.quotes : [];
        const valid = quotes.filter(q => q && Number.isFinite(Number(q.amount)));
        quote = valid.find(q => q.currency === "USD" && q.variant === "MARKET")
          || valid.find(q => q.currency === "USD" && q.variant === "LOW")
          || valid.find(q => q.currency === "USD")
          || valid.find(q => q.currency === "EUR" && q.variant === "MARKET")
          || valid.find(q => q.currency === "EUR" && q.variant === "LOW")
          || valid.find(q => q.currency === "EUR") || valid[0] || null;
      }
    } catch (_) {}
    const hasQuote = !!quote;
    const price = hasQuote ? Number(quote.amount) : (product.index_eur == null ? null : Number(product.index_eur));
    return {
      id: String(product.id), type: "sealed", name: product.name, image: product.image_url || null,
      set: product.set_name || product.kind || "Sealed Pokémon product",
      price: Number.isFinite(price) ? price : null,
      currency: hasQuote ? quote.currency : "EUR",
      source: hasQuote ? (quote.provenance || quote.source || "Pokémon TCG API")
        : (price != null ? "Pokémon TCG API index" : "Pokémon TCG API"),
      condition: "Sealed", variant: hasQuote ? (quote.variant || "") : "INDEX",
      updatedAt: hasQuote ? quote.as_of : (product.last_price_at || product.updated_at || null),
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
  const cache = "public, max-age=7200, stale-while-revalidate=14400";
  try {
    if (kind === "featured") {
      const [cardsResult, sealedResult] = await Promise.allSettled([
        key ? Promise.all(CARD_NAMES.map(name => featuredCard(name, key).catch(() => null))) : Promise.resolve([]),
        fetchSealedProducts(sealedKey)
      ]);
      const cards = cardsResult.status === "fulfilled" ? cardsResult.value.filter(Boolean) : [];
      const sealed = sealedResult.status === "fulfilled" ? sealedResult.value : [];
      return response(200, {
        items: [...cards, ...sealed], cardsSetupRequired: !key,
        sealedUnavailable: sealedResult.status === "rejected",
        sealedError: sealedResult.status === "rejected" ? "Sealed products are temporarily unavailable. Please try again shortly." : "",
        updatedAt: new Date().toISOString(), refresh: "about every 2 hours",
        sources: ["PkmnPrices", "Pokémon TCG API"],
        note: "Trading-card prices use PkmnPrices. Sealed products and available market quotes come from Pokémon TCG API."
      }, cache);
    }
    if (kind === "search") {
      const name = String(url.searchParams.get("name") || "").trim().slice(0, 60);
      const number = String(url.searchParams.get("number") || "").trim().slice(0, 12);
      if (!name && !number) return response(400, { error: "Enter a Pokémon or trading-card name or card number to search." });
      if (!key) return response(503, { setupRequired: true, error: "Trading-card pricing needs the PkmnPrices API key." });
      const filter = number ? "number=" + encodeURIComponent(number) : "name=" + encodeURIComponent(name);
      const list = await request("/cards?" + filter + "&per_page=20&page=1", key);
      const records = Array.isArray(list.data) ? list.data : [];
      const details = await Promise.all(records.map(async first => {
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
            source: price ? price.source : "TCGplayer", condition: price ? price.condition : "Near Mint",
            variant: price ? price.variant : "", updatedAt: price ? price.created_at : null
          };
        } catch (_) { return null; }
      }));
      return response(200, {
        query: name || number, items: details.filter(Boolean), updatedAt: new Date().toISOString(),
        note: "Searches the provider card catalogue across sets, not only WALLORA featured cards. Market prices are provider-supplied daily data, not live quotes."
      }, cache);
    }
    if (kind === "history") {
      const type = url.searchParams.get("type") === "sealed" ? "sealed" : "cards";
      const id = String(url.searchParams.get("id") || "");
      if (type === "sealed") return response(501, { error: "Historical sealed-product prices are not currently available from Pokémon TCG API." });
      if (!key) return response(503, { error: "Trading-card price history requires the PkmnPrices API key." });
      if (!/^\d+$/.test(id)) return response(400, { error: "A valid item ID is required." });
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
