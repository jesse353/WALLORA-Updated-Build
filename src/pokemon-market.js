const BASE = "https://api.pkmnprices.com/v1";
const TCGDEX_BASE = "https://api.tcgdex.net/v2/en";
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
async function tcgdex(path) {
  const upstream = await fetch(TCGDEX_BASE + path, {
    headers: { Accept: "application/json" }
  });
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
  const normal = tcg.normal || {};
  const holo = tcg.holo || {};
  const reverse = tcg.reverse || {};
  const market = [normal.marketPrice, holo.marketPrice, reverse.marketPrice]
    .find(value => Number.isFinite(Number(value)) && value != null);
  if (market != null) return { price: Number(market), currency: "USD", source: "TCGplayer via TCGdex" };
  const cm = pricing.cardmarket || {};
  const eur = [cm.trend, cm.avg, cm.low].find(value => Number.isFinite(Number(value)) && value != null);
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
  const filter = number ? "localId=" + encodeURIComponent(number) : "name=" + encodeURIComponent(name);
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
async function fetchSealedProducts() {
  // Worth the Rip publishes the EV snapshot and a companion sealed-price feed.
  // The companion feed carries TCGplayer product URLs, which provide stable image IDs.
  const [snapshotResponse, pricesResponse] = await Promise.all([
    fetch("https://worththerip.com/ev-snapshot.json", { cache: "no-store", signal: AbortSignal.timeout(15000), headers: { Accept: "application/json", "User-Agent": "WALLORA/1.0 (+https://wallorawall.com)" } }),
    fetch("https://worththerip.com/sealed-prices.json", { cache: "no-store", signal: AbortSignal.timeout(15000), headers: { Accept: "application/json", "User-Agent": "WALLORA/1.0 (+https://wallorawall.com)" } })
  ]);
  if (!snapshotResponse.ok) throw new Error("Worth the Rip sealed-product feed is unavailable.");
  if (!pricesResponse.ok) throw new Error("Worth the Rip sealed-product image links are unavailable.");
  const [snapshot, sealedPrices] = await Promise.all([snapshotResponse.json(), pricesResponse.json()]);
  const results = snapshot && snapshot.results && typeof snapshot.results === "object"
    ? snapshot.results : {};
  const priceResults = sealedPrices && sealedPrices.results && typeof sealedPrices.results === "object"
    ? sealedPrices.results : sealedPrices && sealedPrices.sets && typeof sealedPrices.sets === "object"
      ? sealedPrices.sets : sealedPrices && typeof sealedPrices === "object" ? sealedPrices : {};
  const cleanUrl = value => {
    if (typeof value !== "string") return null;
    const url = value.trim();
    return /^https:\/\//i.test(url) ? url : null;
  };
  const productUrlOf = value => {
    if (!value || typeof value !== "object") return null;
    return cleanUrl(value.url || value.productUrl || value.product_url
      || value.tcgplayerUrl || value.tcgplayer_url || value.href);
  };
  const productIdOf = (value, url) => {
    const direct = value && typeof value === "object"
      ? value.productId || value.tcgplayerId || value.tcgcsvProductId || value.tcgcsv_product_id || value.product_id || value.tcgplayer_id || value.id
      : null;
    if (direct != null && /^\d+$/.test(String(direct))) return String(direct);
    const match = String(url || "").match(/(?:tcgplayer\.com\/product\/|product-images\.tcgplayer\.com\/(?:fit-in\/\d+x\d+\/)?)(\d+)/i);
    return match ? match[1] : null;
  };
  const normalizeName = value => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const findLinkedProduct = (root, productKey, productName) => {
    const wanted = normalizeName(productName);
    const seen = new Set();
    const visit = (node, key, depth) => {
      if (!node || typeof node !== "object" || depth > 8 || seen.has(node)) return null;
      seen.add(node);
      if (normalizeName(node.name) === wanted && productUrlOf(node)) return node;
      if (key === productKey && productUrlOf(node)) return node;
      for (const [childKey, child] of Object.entries(node)) {
        const found = visit(child, childKey, depth + 1);
        if (found) return found;
      }
      return null;
    };
    return visit(root, "", 0);
  };
  const items = [];

  for (const [setKey, set] of Object.entries(results)) {
    if (!set || String(set.game || "").toLowerCase() !== "pokemon" || set.presale === true) continue;
    const products = set.products && typeof set.products === "object" ? set.products : {};
    const priceSet = priceResults[setKey] || (priceResults.sets && priceResults.sets[setKey]) || {};
    const priceProducts = priceSet.products && typeof priceSet.products === "object"
      ? priceSet.products : priceSet;
    for (const [productKey, product] of Object.entries(products)) {
      const price = Number(product && product.sealedPrice);
      if (!product || !product.name || !Number.isFinite(price) || price <= 0) continue;

      const linked = findLinkedProduct(priceProducts, productKey, product.name)
        || findLinkedProduct(priceResults, productKey, product.name);
      const productUrl = productUrlOf(product) || productUrlOf(linked);
      const productId = productIdOf(product, productUrl) || productIdOf(linked, productUrl);
      const directImage = cleanUrl(product.image || product.imageUrl || product.image_url
        || product.imageURL || product.thumbnail || product.thumbnailUrl
        || (linked && (linked.image || linked.imageUrl || linked.image_url || linked.thumbnail)));
      const image = directImage || (productId
        ? "https://product-images.tcgplayer.com/fit-in/400x558/" + productId + ".jpg"
        : null);

      // Never render the old text-only SEALED tile: only include products with real artwork.
      if (!image) continue;
      items.push({
        id: "worththerip:" + setKey + ":" + productKey,
        type: "sealed",
        name: product.name,
        image,
        set: set.name || "Pokémon sealed product",
        price,
        currency: "USD",
        source: "TCGplayer via Worth the Rip",
        condition: "Sealed",
        variant: productKey,
        updatedAt: snapshot.fetchedAt || snapshot.sourceLastUpdated || null,
        productUrl,
        ev: Number.isFinite(Number(product.ev)) ? Number(product.ev) : null,
        evPerPack: Number.isFinite(Number(product.evPerPack)) ? Number(product.evPerPack) : null,
        marginPct: Number.isFinite(Number(product.marginPct)) ? Number(product.marginPct) : null
      });
    }
  }

  if (!items.length) {
    throw new Error("Worth the Rip returned no Pokémon sealed products with verified product artwork.");
  }
  return items.slice(0, 60);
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
export async function handlePokemonMarket(request, env) {
  if (request.method !== "GET") return response(405, { error: "Method not allowed" });
  const url = new URL(request.url);
  const kind = String(url.searchParams.get("kind") || "featured");
  const key = String(env.PKMNPRICES_API_KEY || "");
  const cache = "public, max-age=7200, stale-while-revalidate=14400";
  try {
    if (kind === "featured") {
      const [cardsResult, sealedResult] = await Promise.allSettled([
        Promise.all(CARD_NAMES.map(name => featuredCard(name, key).catch(() => null))),
        fetchSealedProducts()
      ]);
      const cards = cardsResult.status === "fulfilled" ? cardsResult.value.filter(Boolean) : [];
      const sealed = sealedResult.status === "fulfilled" ? sealedResult.value : [];
      const sealedUnavailable = sealedResult.status === "rejected";
      return response(200, {
        items: [...cards, ...sealed],
        cardsSetupRequired: !key,
        sealedUnavailable,
        sealedError: sealedUnavailable ? String(sealedResult.reason && sealedResult.reason.message || "Sealed-product feed unavailable.").slice(0,180) : "",
        updatedAt: new Date().toISOString(),
        refresh: "about every 2 hours",
        sources: ["PkmnPrices", "TCGdex", "Worth the Rip"],
        note: "Trading-card prices use PkmnPrices and TCGdex. Pokémon sealed-product market prices come from Worth the Rip (TCGplayer market snapshots), refreshed about every two hours."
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
