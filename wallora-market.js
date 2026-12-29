(() => {
  const API = "/api/coingecko";
  const CACHE = "wallora.coingecko.solana.v1";
  const REFRESH_MS = 5 * 60 * 1000;
  let busy = false, pending = false, lastRun = 0, chartDays = 7;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const money = (n) => {
    if (!Number.isFinite(Number(n))) return "—";
    const v = Number(n);
    return "$" + v.toLocaleString(undefined, {minimumFractionDigits: v < 1 ? 4 : 2, maximumFractionDigits: v < 1 ? 6 : 2});
  };
  const compact = (n) => Number.isFinite(Number(n)) ? "$" + Intl.NumberFormat(undefined,{notation:"compact",maximumFractionDigits:2}).format(Number(n)) : "—";
  const safe = (n) => Number.isFinite(Number(n)) ? Number(n) : null;
  const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE) || "null"); } catch (_) { return null; } };
  const writeCache = (v) => { try { localStorage.setItem(CACHE, JSON.stringify(v)); } catch (_) {} };
  const ageLabel = (ts) => ts ? "Updated " + new Date(ts).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : "Not updated yet";

  function cachedChart(cached, days) {
    return cached && cached.charts && cached.charts[String(days)] || (days === 7 ? cached && cached.chart : null) || null;
  }

  function card(data, chart, stale, error) {
    const root = document.getElementById("cg-market");
    if (!root) return;
    if (!data) {
      root.innerHTML = '<div class="msg"><b>Solana market data</b><br><span style="color:var(--mute);font-size:13px">' + esc(error || "Waiting for CoinGecko connection.") + '</span><button class="btn o" data-cg-refresh style="margin-top:10px">Retry</button></div>';
      return;
    }
    const change = safe(data.price_change_percentage_24h);
    const positive = change !== null && change >= 0;
    const prices = chart && Array.isArray(chart.prices) ? chart.prices.map(p => safe(p[1])).filter(v => v !== null) : [];
    const trendLabel = chartDays === 1 ? "24-hour" : "7-day";
    const rangeControls = '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:16px 0 7px"><b style="font-size:12px">' + trendLabel + ' price trend</b><div role="group" aria-label="Chart range" style="display:flex;gap:6px"><button type="button" data-cg-range="1" aria-pressed="' + (chartDays===1) + '" style="border:1px solid ' + (chartDays===1?'var(--amber)':'var(--line)') + ';border-radius:999px;padding:6px 11px;color:' + (chartDays===1?'var(--amber)':'var(--mute)') + ';font-size:11px">24H</button><button type="button" data-cg-range="7" aria-pressed="' + (chartDays===7) + '" style="border:1px solid ' + (chartDays===7?'var(--amber)':'var(--line)') + ';border-radius:999px;padding:6px 11px;color:' + (chartDays===7?'var(--amber)':'var(--mute)') + ';font-size:11px">7D</button></div></div>';
    let path = "";
    if (prices.length > 1) {
      const min = Math.min(...prices), max = Math.max(...prices), span = max - min || 1;
      path = prices.map((v,i) => (i/(prices.length-1)*320).toFixed(1)+","+(72-(v-min)/span*60).toFixed(1)).join(" ");
    }
    const updated = data.last_updated || (readCache() || {}).savedAt;
    root.innerHTML =
      '<div class="msg" style="margin-top:14px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>LIVE SOLANA MARKET</b><span class="chip" style="min-height:24px;padding:2px 8px;font-size:10px;cursor:default">' + (stale ? "Cached data" : "CoinGecko") + '</span></div>' +
        '<div style="display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin:14px 0 12px"><div><small style="color:var(--mute)">SOL / USD</small><div style="font:600 30px var(--disp)">' + money(data.current_price) + '</div></div><span style="font-weight:600;color:' + (positive ? "var(--good)" : "var(--bad)") + '">' + (change === null ? "—" : (positive ? "+" : "") + change.toFixed(2) + "%") + ' <small style="color:var(--mute);font-weight:400">24h</small></span></div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
          '<div><small style="color:var(--mute)">Market cap</small><b style="display:block">' + compact(data.market_cap) + '</b></div>' +
          '<div><small style="color:var(--mute)">24h volume</small><b style="display:block">' + compact(data.total_volume) + '</b></div>' +
          '<div><small style="color:var(--mute)">Market rank</small><b style="display:block">' + (data.market_cap_rank ? "#" + data.market_cap_rank : "—") + '</b></div>' +
          '<div><small style="color:var(--mute)">24h high / low</small><b style="display:block;font-size:12px">' + money(data.high_24h) + ' / ' + money(data.low_24h) + '</b></div>' +
        '</div>' +
        rangeControls +
        (path ? '<div><svg viewBox="0 0 320 82" role="img" aria-label="Solana ' + trendLabel + ' price chart" style="width:100%;height:auto;overflow:visible"><polyline points="' + path + '" fill="none" stroke="var(--amber)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg><small style="color:var(--mute)">USD · ' + (chartDays===1 ? "24 hours" : "7 days") + '</small></div>' : '<p class="note">The ' + trendLabel + ' chart is temporarily unavailable.</p>') +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px"><small style="color:var(--mute)">' + ageLabel(updated) + ' · CoinGecko</small><button data-cg-refresh style="color:var(--amber);font-size:12px">Refresh</button></div>' +
        (error ? '<p class="note" style="margin-bottom:0">' + esc(error) + '</p>' : '') +
      '</div>';
  }

  async function refresh(force) {
    const now = Date.now(), cached = readCache(), days = chartDays;
    if (!force && cached && cached.market && cachedChart(cached, days) && now - cached.savedAt < REFRESH_MS) {
      card(cached.market, cachedChart(cached, days), false);
      return;
    }
    if (busy) { pending = true; return; }
    busy = true;
    const root = document.getElementById("cg-market");
    if (root && !cached) root.innerHTML = '<div class="msg">Loading live Solana market data…</div>';
    try {
      const results = await Promise.all([
        fetch(API + "?type=market", {headers:{accept:"application/json"}}),
        fetch(API + "?type=chart&days=" + days, {headers:{accept:"application/json"}})
      ]);
      const m = results[0], c = results[1];
      if (!m.ok) { const e = await m.json().catch(()=>({})); throw new Error(e.error || "Market request failed (" + m.status + ")."); }
      const markets = await m.json();
      let chart = null, chartError = "";
      if (c.ok) { try { chart = await c.json(); } catch (_) { chartError = "The " + (days===1?"24-hour":"7-day") + " chart is temporarily unavailable."; } }
      else chartError = "The " + (days===1?"24-hour":"7-day") + " chart is temporarily unavailable.";
      if (!Array.isArray(markets) || !markets[0]) throw new Error("CoinGecko returned no Solana market record.");
      const previous = readCache() || {};
      const charts = Object.assign({}, previous.charts || {});
      if (previous.chart && !charts["7"]) charts["7"] = previous.chart;
      if (chart) charts[String(days)] = chart;
      const value = {market:markets[0],charts,chart:charts["7"] || null,savedAt:Date.now()};
      writeCache(value);
      lastRun = Date.now();
      card(value.market, chart, false, chartError);
    } catch (e) {
      if (cached && cached.market) card(cached.market, cachedChart(cached, days), true, e.message);
      else card(null, null, false, e.message);
    } finally {
      busy = false;
      if (pending) { pending = false; refresh(true); }
    }
  }

  function mount() {
    const root = document.getElementById("cg-market");
    if (!root) return;
    if (!root.dataset.bound) {
      root.dataset.bound = "1";
      root.addEventListener("click", e => {
        if (e.target.closest("[data-cg-refresh]")) { refresh(true); return; }
        const range = e.target.closest("[data-cg-range]");
        if (range) {
          const next = Number(range.dataset.cgRange);
          if (next === 1 || next === 7) { chartDays = next; refresh(true); }
        }
      });
    }
    refresh(false);
  }
  window.WALLORA_MARKET = {mount, refresh: () => refresh(true)};
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, {once:true}); else mount();
  document.addEventListener("visibilitychange", () => {if (!document.hidden && Date.now()-lastRun>REFRESH_MS) refresh(false);});
  setInterval(() => {if (!document.hidden) refresh(false);}, REFRESH_MS);
})();