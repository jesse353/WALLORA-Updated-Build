(() => {
  const API = "/api/coingecko";
  const CACHE = "wallora.coingecko.solana.v1";
  const REFRESH_MS = 5 * 60 * 1000;
  let busy = false, lastRun = 0;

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

  function card(data, chart, stale, error) {
    const root = document.getElementById("cg-market");
    if (!root) return;
    if (!data) {
      root.innerHTML = '<div class="msg"><b>Solana market data</b><br><span style="color:var(--mute);font-size:13px">' + (error || "Waiting for CoinGecko connection.") + '</span><button class="btn o" data-cg-refresh style="margin-top:10px">Retry</button></div>';
      return;
    }
    const change = safe(data.price_change_percentage_24h);
    const positive = change !== null && change >= 0;
    const prices = chart && Array.isArray(chart.prices) ? chart.prices.map(p => safe(p[1])).filter(v => v !== null) : [];
    let path = "";
    if (prices.length > 1) {
      const min = Math.min(...prices), max = Math.max(...prices), span = max - min || 1;
      path = prices.map((v,i) => (i/(prices.length-1)*320).toFixed(1)+","+ (72-(v-min)/span*60).toFixed(1)).join(" ");
    }
    const updated = data.last_updated || (readCache() || {}).savedAt;
    root.innerHTML = `
      <div class="msg" style="margin-top:14px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>LIVE SOLANA MARKET</b><span class="chip" style="min-height:24px;padding:2px 8px;font-size:10px;cursor:default">${stale ? "Cached data" : "CoinGecko"}</span></div>
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin:14px 0 12px">
          <div><small style="color:var(--mute)">SOL / USD</small><div style="font:600 30px var(--disp)">${money(data.current_price)}</div></div>
          <span style="font-weight:600;color:${positive ? "var(--good)" : "var(--bad)"}">${change === null ? "—" : (positive ? "+" : "") + change.toFixed(2) + "%"} <small style="color:var(--mute);font-weight:400">24h</small></span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div><small style="color:var(--mute)">Market cap</small><b style="display:block">${compact(data.market_cap)}</b></div>
          <div><small style="color:var(--mute)">24h volume</small><b style="display:block">${compact(data.total_volume)}</b></div>
          <div><small style="color:var(--mute)">Market rank</small><b style="display:block">${data.market_cap_rank ? "#"+data.market_cap_rank : "—"}</b></div>
          <div><small style="color:var(--mute)">24h high / low</small><b style="display:block;font-size:12px">${money(data.high_24h)} / ${money(data.low_24h)}</b></div>
        </div>
        ${path ? '<div style="margin-top:18px"><div style="display:flex;justify-content:space-between;margin-bottom:6px"><b style="font-size:12px">7-day price trend</b><small style="color:var(--mute)">USD · 7 days</small></div><svg viewBox="0 0 320 82" role="img" aria-label="Solana seven day price chart" style="width:100%;height:auto;overflow:visible"><polyline points="'+path+'" fill="none" stroke="var(--amber)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>' : ""}
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px"><small style="color:var(--mute)">${ageLabel(updated)} · CoinGecko</small><button data-cg-refresh style="color:var(--amber);font-size:12px">Refresh</button></div>
        ${error ? '<p class="note" style="margin-bottom:0">'+error+'</p>' : ""}
      </div>`;
  }

  async function refresh(force) {
    const now = Date.now(), cached = readCache();
    if (busy) return;
    if (!force && cached && now - cached.savedAt < REFRESH_MS) { card(cached.market, cached.chart, false); return; }
    busy = true;
    const root = document.getElementById("cg-market");
    if (root && !cached) root.innerHTML = '<div class="msg">Loading live Solana market data…</div>';
    try {
      const [m,c] = await Promise.all([
        fetch(API+"?type=market",{headers:{accept:"application/json"}}),
        fetch(API+"?type=chart",{headers:{accept:"application/json"}})
      ]);
      if (!m.ok) { const e=await m.json().catch(()=>({})); throw new Error(e.error || "Market request failed ("+m.status+")."); }
      const markets = await m.json();
      let chart = null, chartError = "";
      if (c.ok) { try { chart = await c.json(); } catch (_) { chartError = "The seven-day chart is temporarily unavailable."; } }
      else chartError = "The seven-day chart is temporarily unavailable.";
      if (!Array.isArray(markets) || !markets[0]) throw new Error("CoinGecko returned no Solana market record.");
      const value = {market:markets[0],chart,savedAt:Date.now()};
      writeCache(value); lastRun=Date.now(); card(value.market,value.chart,false,chartError);
    } catch (e) {
      if (cached && cached.market) card(cached.market,cached.chart,true,e.message);
      else card(null,null,false,e.message);
    } finally { busy=false; }
  }

  function mount() {
    const root=document.getElementById("cg-market");
    if (!root) return;
    if (!root.dataset.bound) {
      root.dataset.bound="1";
      root.addEventListener("click",e=>{if(e.target.closest("[data-cg-refresh]")) refresh(true);});
    }
    refresh(false);
  }
  window.WALLORA_MARKET = { mount, refresh: () => refresh(true) };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",mount,{once:true}); else mount();
  document.addEventListener("visibilitychange",()=>{if(!document.hidden && Date.now()-lastRun>REFRESH_MS) refresh(false);});
  setInterval(()=>{if(!document.hidden) refresh(false);},REFRESH_MS);
})();
