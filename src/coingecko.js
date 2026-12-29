const BASE = "https://api.coingecko.com/api/v3";

export async function handleCoinGecko(request, env) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "public, max-age=60, stale-while-revalidate=240",
    "access-control-allow-origin": "*"
  };
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });
  if (request.method !== "GET") return reply(405, { error: "Method not allowed" });
  const key = String(env.COINGECKO_DEMO_API_KEY || "");
  if (!key) return reply(503, { error: "CoinGecko API key is not configured on the server." });
  const type = String(new URL(request.url).searchParams.get("type") || "market");
  const paths = {
    market: "/coins/markets?vs_currency=usd&ids=solana&price_change_percentage=24h",
    chart: "/coins/solana/market_chart?vs_currency=usd&days=" + (new URL(request.url).searchParams.get("days") === "1" ? "1" : "7")
  };
  if (!Object.prototype.hasOwnProperty.call(paths, type)) return reply(400, { error: "Unsupported data type." });
  try {
    const upstream = await fetch(BASE + paths[type], {
      headers: { "x-cg-demo-api-key": key, accept: "application/json" },
      signal: AbortSignal.timeout(12000)
    });
    const body = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return reply(upstream.status === 429 ? 429 : 502, {
      error: upstream.status === 429 ? "CoinGecko rate limit reached. Try again shortly." : "CoinGecko could not provide market data.",
      upstreamStatus: upstream.status
    });
    return reply(200, body);
  } catch (_) {
    return reply(504, { error: "CoinGecko request timed out or is temporarily unavailable." });
  }
}
