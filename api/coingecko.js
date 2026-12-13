const BASE = "https://api.coingecko.com/api/v3";

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=240");
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const key = process.env.COINGECKO_DEMO_API_KEY;
  if (!key) return res.status(503).json({ error: "CoinGecko API key is not configured on the server." });

  const type = String(req.query.type || "market");
  const paths = {
    market: "/coins/markets?vs_currency=usd&ids=solana&price_change_percentage=24h",
    chart: "/coins/solana/market_chart?vs_currency=usd&days=7&interval=daily"
  };
  if (!Object.prototype.hasOwnProperty.call(paths, type)) {
    return res.status(400).json({ error: "Unsupported data type." });
  }

  try {
    const upstream = await fetch(BASE + paths[type], {
      headers: { "x-cg-demo-api-key": key, accept: "application/json" },
      signal: AbortSignal.timeout(12000)
    });
    const body = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const status = upstream.status === 429 ? 429 : 502;
      return res.status(status).json({
        error: upstream.status === 429 ? "CoinGecko rate limit reached. Try again shortly." : "CoinGecko could not provide market data.",
        upstreamStatus: upstream.status
      });
    }
    return res.status(200).json(body);
  } catch (error) {
    return res.status(504).json({ error: "CoinGecko request timed out or is temporarily unavailable." });
  }
};
