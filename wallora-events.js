(() => {
  /* WALLORA Solana Pulse: verified event feed + Pulse screen layout.
     - The events card (render/mount/refresh) owns #solana-events.
     - install() swaps in the card-based Pulse screen once the main app script has loaded.
       It keeps the detailed zigzag price chart (pulseChart in index.html) untouched. */
  const API="/api/solana-events";
  const CACHE="wallora.solana.events.v1";
  const MAX_AGE=15*60*1000;
  const CATS=["All","Conference","Hackathon","Workshop","Community","Network"];
  const LUMA="https://luma.com/calendar/cal-J8WZ4jDbwzD9TWi";
  let busy=false, filter="All", lastData=null, lastEvents=[];
  const savedReminderIds=new Set();
  let remindersLoaded=false;
  const reminderId=value=>String(value||"").replace(/[^A-Za-z0-9_-]/g,"_").slice(0,120);

  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const read=()=>{try{return JSON.parse(localStorage.getItem(CACHE)||"null")}catch(_){return null}};
  const save=v=>{try{localStorage.setItem(CACHE,JSON.stringify(v))}catch(_){}};
  const safeUrl=u=>/^https?:\/\//i.test(String(u||""))?String(u):LUMA;
  const validDate=v=>{if(!v)return null;const d=new Date(v);return Number.isNaN(d.getTime())?null:d};
  const dateLabel=v=>{const d=validDate(v);return d?d.toLocaleString([], {weekday:"short",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",timeZoneName:"short"}):"Date shown on event page"};
  const timeLabel=v=>{const d=validDate(v);return d?d.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}):"recently"};

  /* hide events that have already finished; soonest first, undated last */
  const upcoming=list=>{
    const now=Date.now(),far=Number.MAX_SAFE_INTEGER;
    return list.filter(e=>{const s=validDate(e.startAt);if(!s)return true;const en=validDate(e.endAt);return Math.max(s.getTime(),en?en.getTime():0)>=now})
      .sort((a,b)=>{const x=validDate(a.startAt),y=validDate(b.startAt);return (x?x.getTime():far)-(y?y.getTime():far)});
  };

  const dateBlock=e=>{
    const d=validDate(e.startAt);
    return d?`<div class="pev-date" aria-hidden="true"><b>${d.getDate()}</b><span>${esc(d.toLocaleDateString([], {month:"short"}))}</span></div>`
            :`<div class="pev-date tba" aria-hidden="true"><b>TBA</b></div>`;
  };
  const eventRow=e=>{
    const id=esc(e.id||""),title=esc(e.title||"Solana ecosystem event"),start=esc(e.startAt||""),end=esc(e.endAt||""),place=esc(e.place||"");
    const isReminderSet=!!(remindersLoaded&&e.startAt&&e.id&&savedReminderIds.has(reminderId(e.id)));
    const remind=remindersLoaded&&e.startAt&&e.id?(isReminderSet?`<span class="pev-btn pev-reminder-set" role="status" aria-label="Reminder set">✓ Reminder set</span>`:`<button type="button" class="pev-btn" data-event-reminder="${id}" data-event-title="${title}" data-event-start="${start}" data-event-end="${end}" data-event-place="${place}" data-event-url="${esc(e.url||"")}">Remind me</button>`):"";
    return `<article class="pev-row">${dateBlock(e)}<div class="pev-body">
      <h3>${title}</h3>
      <p class="pev-meta"><span class="pev-cat">${esc(e.category||"Community")}</span>${esc(e.place||"Location on event page")}</p>
      <p class="pev-time">${esc(dateLabel(e.startAt))}</p>
      <div class="pev-acts"><a class="pev-btn pri" href="${esc(safeUrl(e.url))}" target="_blank" rel="noopener noreferrer">Details ↗</a><button type="button" class="pev-btn" data-event-calendar="${id}" data-event-title="${title}" data-event-start="${start}" data-event-end="${end}" data-event-place="${place}">Add to calendar</button>${remind}</div>
    </div></article>`;
  };

  function markCalendar(events){
    const grid=document.querySelector(".cal .cg");
    if(!grid)return;
    grid.querySelectorAll("[data-cal-day]").forEach(cell=>{cell.classList.remove("ev");cell.removeAttribute("title")});
    const today=new Date(),byDay=new Map();
    events.forEach(event=>{const d=validDate(event.startAt);if(d&&d.getFullYear()===today.getFullYear()&&d.getMonth()===today.getMonth()){byDay.set(d.getDate(),[...(byDay.get(d.getDate())||[]),event.title])}});
    byDay.forEach((titles,day)=>{const cell=grid.querySelector('[data-cal-day="'+day+'"]');if(cell){cell.classList.add("ev");cell.title=titles.join(" · ")}});
    const box=document.getElementById("pc-day");
    if(box&&!box.dataset.day){
      const next=events.find(e=>validDate(e.startAt));
      box.innerHTML=next?`Next verified event: <b>${esc(next.title)}</b><br><span>${esc(dateLabel(next.startAt))}</span>`:"No verified events are listed yet.";
    }
  }

  function render(data,error,stale=false){
    const root=document.getElementById("solana-events"); if(!root)return;
    lastData=data||{events:[]};
    const events=upcoming(Array.isArray(lastData.events)?lastData.events:[]);
    lastEvents=events;
    const visible=events.filter(e=>filter==="All"||e.category===filter);
    root.innerHTML=`
      <div class="pev-card">
        <div class="pev-top"><span class="pev-title">Upcoming Solana events</span><span class="pm-pill">${stale?"Saved feed":"Official Solana calendar"}</span></div>
        <p class="pev-sub">Collected from the Solana Foundation's public Luma calendar. A date shows only when the organiser publishes one; otherwise open their page. Times use your timezone.</p>
        <div class="pev-filters" role="group" aria-label="Event category">${CATS.map(c=>`<button type="button" class="chip ${filter===c?"on":""}" data-event-filter="${c}" aria-pressed="${filter===c}">${c}</button>`).join("")}</div>
        <div class="pev-list">${visible.length?visible.map(eventRow).join(""):`<div class="pev-empty"><b>No ${filter==="All"?"upcoming":filter.toLowerCase()} events found</b>Try another filter, or open the official calendar below.</div>`}</div>
        <div class="pev-foot"><span>Checked ${lastData.checkedAt?timeLabel(lastData.checkedAt):"—"} · refreshes every 15 min</span><button type="button" data-events-refresh>Refresh</button></div>
        ${error?'<p class="pev-error">'+esc(error)+'</p>':""}
        <div class="pev-links"><a class="pev-btn" href="${LUMA}" target="_blank" rel="noopener noreferrer">Solana Foundation calendar ↗</a><a class="pev-btn" href="https://hackathons.solana.com/" target="_blank" rel="noopener noreferrer">Solana hackathons ↗</a></div>
      </div>`;
    markCalendar(events);
  }

  function calendarText(value){return String(value||"").replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;");}
  function calendarStamp(value){const d=new Date(value);return Number.isNaN(d.getTime())?"":d.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");}
  function addToCalendar(button){
    const start=calendarStamp(button.dataset.eventStart);if(!start){alert("This event has no confirmed start time yet. Open the organiser’s page for details.");return;}
    const end=calendarStamp(button.dataset.eventEnd)||new Date(new Date(button.dataset.eventStart).getTime()+3600000).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
    const title=calendarText(button.dataset.eventTitle||"Solana ecosystem event"),place=calendarText(button.dataset.eventPlace);
    const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//WALLORA//Solana Pulse//EN","CALSCALE:GREGORIAN","BEGIN:VEVENT","UID:wallora-"+calendarText(button.dataset.eventCalendar||start)+"@wallora","DTSTAMP:"+calendarStamp(new Date().toISOString()),"DTSTART:"+start,"DTEND:"+end,"SUMMARY:"+title];
    if(place)lines.push("LOCATION:"+place);
    lines.push("DESCRIPTION:"+calendarText("Solana ecosystem event from the Solana Foundation public calendar."));
    lines.push("END:VEVENT","END:VCALENDAR");
    const blob=new Blob([lines.join("\r\n")],{type:"text/calendar;charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="wallora-"+(button.dataset.eventCalendar||"solana-event")+".ics";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  async function refresh(force=false){
    if(busy)return;const cached=read(),root=document.getElementById("solana-events");if(!root)return;
    if(!force&&cached&&Date.now()-cached.savedAt<MAX_AGE){render(cached.data);return}
    busy=true;if(!cached)root.innerHTML='<div class="pev-card pev-load">Loading verified Solana event listings…</div>';
    try{
      const r=await fetch(API,{headers:{accept:"application/json"}});
      const data=await r.json();if(!r.ok||!data.success)throw new Error(data.error||"Official event feed is temporarily unavailable.");
      save({data,savedAt:Date.now()});render(data);
    }catch(e){if(cached?.data)render(cached.data,e.message,true);else render({events:[],checkedAt:null},e.message)}
    finally{busy=false}
  }
  async function loadSavedReminders(){
    try{
      const reminders=await window.WalloraPush.listEventReminders();
      savedReminderIds.clear();
      reminders.forEach(item=>{if(item&&item.id)savedReminderIds.add(reminderId(item.id))});
    }catch(error){console.warn("[WALLORA event reminders]",error)}
    finally{remindersLoaded=true;if(lastData)render(lastData)}
  }

  function mount(){
    const root=document.getElementById("solana-events");if(!root||root.dataset.bound)return;
    root.dataset.bound="1";
    root.addEventListener("click",async e=>{
      const reminder=e.target.closest("[data-event-reminder]");
      if(reminder){
        const b=reminder;b.disabled=true;b.textContent="Saving…";
        const event={id:b.dataset.eventReminder,title:b.dataset.eventTitle,startAt:b.dataset.eventStart,endAt:b.dataset.eventEnd,place:b.dataset.eventPlace,url:b.dataset.eventUrl};
        const choice=window.prompt("Remind me before this event starts: enter 10, 30 or 60 minutes.","10");
        if(choice===null){b.disabled=false;b.textContent="Remind me";return}
        const minutes=Number(choice);
        if(![10,30,60].includes(minutes)){alert("Choose 10, 30 or 60 minutes.");b.disabled=false;b.textContent="Remind me";return}
        try{await window.WalloraPush.saveEventReminder(event,minutes);savedReminderIds.add(reminderId(event.id));render(lastData||{events:[]})}
        catch(error){alert(error.message||"Could not save reminder.");b.disabled=false;b.textContent="Remind me"}
        return;
      }
      const calendar=e.target.closest("[data-event-calendar]");if(calendar){addToCalendar(calendar);return}
      const f=e.target.closest("[data-event-filter]");if(f){filter=f.dataset.eventFilter;render(lastData||read()?.data||{events:[]});return}
      if(e.target.closest("[data-events-refresh]"))refresh(true);
    });
    loadSavedReminders();
    refresh(false);
  }
  window.WALLORA_EVENTS={mount,refresh:()=>refresh(true)};
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();

  /* Advanced calendar: tap a marked day to see its verified events */
  document.addEventListener("click",e=>{
    const cell=e.target.closest(".pc-cal [data-cal-day]");if(!cell)return;
    const box=document.getElementById("pc-day");if(!box)return;
    const now=new Date(),day=Number(cell.dataset.calDay);
    const list=lastEvents.filter(ev=>{const d=validDate(ev.startAt);return d&&d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth()&&d.getDate()===day});
    const label=new Date(now.getFullYear(),now.getMonth(),day).toLocaleDateString([], {weekday:"long",day:"numeric",month:"long"});
    box.dataset.day=String(day);
    box.innerHTML="<b>"+esc(label)+"</b>"+(list.length?list.map(ev=>'<p><a href="'+esc(safeUrl(ev.url))+'" target="_blank" rel="noopener noreferrer">'+esc(ev.title)+'</a><br><span>'+esc(dateLabel(ev.startAt))+'</span></p>').join(""):"<p>No verified events on this day.</p>");
  });

  /* ---------------- Pulse screen (market card, calendar, events) ---------------- */
  const bigMoney=n=>{n=Number(n);if(!Number.isFinite(n))return"—";const a=Math.abs(n);return"$"+(a>=1e12?(n/1e12).toFixed(2)+"tn":a>=1e9?(n/1e9).toFixed(2)+"bn":a>=1e6?(n/1e6).toFixed(2)+"m":n.toLocaleString(undefined,{maximumFractionDigits:2}))};

  function renderMarket(){
    const el=document.getElementById("cg-market");if(!el)return;
    const P=PULSE_DATA;
    const head='<div class="pm-top"><span class="pm-title">Live Solana market</span><span class="pm-pill">CoinGecko</span></div>';
    if(P.loading&&!P.market&&!P.marketError){el.innerHTML='<div class="pm-card">'+head+'<p class="pm-msg">Loading Solana market data…</p></div>';return}
    if(P.marketError){el.innerHTML='<div class="pm-card">'+head+'<p class="pm-msg">'+esc(P.marketError)+'</p><button type="button" class="btn o" data-a="pulseRefresh">Try again</button></div>';return}
    const m=P.market;
    if(!m){el.innerHTML='<div class="pm-card">'+head+'<p class="pm-msg">Solana market data is not available yet.</p></div>';return}
    const ch=Number(m.price_change_percentage_24h),hasCh=Number.isFinite(ch),up=hasCh&&ch>=0;
    const chText=hasCh?(up?"+":"−")+Math.abs(ch).toFixed(2)+"%":"—";
    const chart=P.chartError?'<p class="pm-msg">'+esc(P.chartError)+'</p>':(P.chart&&P.chart.prices?pulseChart(P.chart.prices):'<p class="pm-msg">'+(P.loading?"Updating price history…":"Price history is not available yet.")+"</p>");
    const ranges=["1","7"].map(r=>'<button type="button" class="chip'+(P.range===r?" on":"")+'" data-a="pulseRange" data-range="'+r+'" aria-pressed="'+(P.range===r)+'"'+(P.loading?" disabled":"")+">"+(r==="1"?"24H":"7D")+"</button>").join("");
    const stat=(label,value,cls="")=>'<div class="pm-cell"><small>'+label+'</small><b class="'+cls+'">'+value+"</b></div>";
    el.innerHTML='<div class="pm-card">'+head+
      '<div class="pm-price"><div><small>SOL / USD</small><b>'+pulseMoney(m.current_price)+'</b></div><span class="pm-chg '+(hasCh?(up?"up":"down"):"")+'">'+chText+"<small>24h</small></span></div>"+
      '<div class="pm-grid">'+stat("Market cap",bigMoney(m.market_cap))+stat("24h volume",bigMoney(m.total_volume))+stat("Market rank",m.market_cap_rank?"#"+m.market_cap_rank:"—")+stat("24h high / low",pulseMoney(m.high_24h)+" / "+pulseMoney(m.low_24h),"small")+"</div>"+
      '<div class="pm-trend"><div class="pm-trend-head"><b>'+(P.range==="1"?"24-hour":"7-day")+' price trend</b><div class="pm-range" role="group" aria-label="Chart range">'+ranges+"</div></div><div class=\"pm-chart\">"+chart+"</div></div>"+
      '<div class="pm-foot"><span>Updated '+timeLabel(m.last_updated)+' · CoinGecko</span><button type="button" data-a="pulseRefresh"'+(P.loading?" disabled":"")+">Refresh</button></div></div>";
  }

  /* market + chart only: events are loaded (once) by the events card above */
  async function pulseLoadMarket(force){
    const P=PULSE_DATA;
    if(P.loading)return;
    if(!force&&P.loaded&&Date.now()-P.loadedAt<600000){renderMarket();return}
    P.loading=true;P.marketError="";P.chartError="";renderMarket();
    const json=(url,fail)=>fetch(url,{cache:"no-store"}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||fail+" ("+r.status+").");return d});
    const jobs=await Promise.allSettled([
      json("/api/coingecko?type=market","CoinGecko market request failed").then(d=>Array.isArray(d)?d[0]:d),
      json("/api/coingecko?type=chart&days="+encodeURIComponent(P.range),"CoinGecko chart request failed")
    ]);
    if(jobs[0].status==="fulfilled")P.market=jobs[0].value;else P.marketError=(jobs[0].reason&&jobs[0].reason.message)||"CoinGecko market data could not load.";
    if(jobs[1].status==="fulfilled")P.chart=jobs[1].value;else P.chartError=(jobs[1].reason&&jobs[1].reason.message)||"Price chart data could not load.";
    P.loading=false;P.loaded=true;P.loadedAt=Date.now();renderMarket();
  }

  function pulseScreen(){
    const adv=S.pm==="advanced";
    const modes=[["simple","Simple"],["advanced","Advanced"]].map(([k,n])=>'<button type="button" class="chip'+((adv?"advanced":"simple")===k?" on":"")+'" data-a="pm" data-id="'+k+'" aria-pressed="'+((adv?"advanced":"simple")===k)+'">'+n+"</button>").join("");
    return `<div class="pulse-screen">
 <div class="hhero wl pulse-hero"><div class="wimg sc-p_sig"></div><div class="shade"></div><div class="in"><small class="k">WALLORA</small><h2 style="font-size:30px">SOLANA PULSE</h2><p>Live Solana market data, ecosystem events and calendar wallpapers.</p><span class="tag" style="position:static;display:inline-flex"><i></i>Live market · official event listings</span></div></div>
 <section class="pulse-market" aria-label="Solana market"><div id="cg-market" aria-live="polite"><div class="pm-card"><p class="pm-msg">Connecting to CoinGecko…</p></div></div></section>
 <section class="pulse-calendar" aria-label="Calendar">
  <div class="pc-head"><h2 class="sec">Calendar</h2><div class="pc-toggle" role="group" aria-label="Calendar mode">${modes}</div></div>
  <div class="cal pc-cal"><h4><span>${pHead()}</span><small>${adv?"Advanced Web3 calendar":"Simple calendar"}</small></h4>${calMonth()}${adv?'<div class="pc-day" id="pc-day">Tap a marked day to see its events.</div>':""}<p class="pc-note">Dots mark days with a verified event. The grid follows your device date and timezone.</p></div>
 </section>
 <section class="pulse-events" aria-label="Solana ecosystem events"><div id="solana-events" aria-live="polite"><div class="pev-card pev-load">Loading upcoming Solana events…</div></div></section>
 <details class="pulse-more"><summary>Wallpaper and calendar tools <span>Explore more Pulse features</span></summary><div class="pulse-more-body">
 <section><div class="sech"><h2 class="sec">Concept Wallpapers</h2></div><div class="g2">${PULSE().map(w=>wcard(w,"e")).join("")}</div></section>
 <section><div class="sech"><h2 class="sec">Calendar Collections</h2></div>${PCOLS.map(c=>`<button class="li" data-a="feat" data-id="${c.id}"><span class="th wl"><div class="wimg sc-${c.sc}"></div></span><span class="tx"><b>${esc(c.t)}</b><small>${esc(c.b)}</small></span>${ic("chev",16)}</button>`).join("")}</section>
 <section><div class="sech"><h2 class="sec">Calendar tools</h2></div><div class="pulse-tools">${[["Event reminders","Save an event and receive a push notification before it starts","Staging"],["Personal calendar sync","Export confirmed events to your phone calendar","Ready"],["Native live calendar","Android home-screen widget · refreshes every 30 minutes","Test APK"]].map(([a,b,status])=>`<div class="li"><span class="tx"><b>${a}</b><small>${b}</small></span><span class="chip">${status}</span></div>`).join("")}</div></section>
 </div></details></div>`;
  }

  const CSS=`
.pulse-screen{gap:20px;padding-bottom:40px}
.pulse-screen .pm-card,.pulse-screen .pev-card{border:1px solid var(--line);border-radius:18px;background:var(--card);padding:16px;min-width:0}
.pulse-screen .pm-top,.pulse-screen .pev-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.pulse-screen .pm-title,.pulse-screen .pev-title{font-size:11.5px;font-weight:650;letter-spacing:.09em;text-transform:uppercase;color:var(--fg)}
.pulse-screen .pm-pill{flex:none;border:1px solid var(--line);border-radius:999px;padding:3px 9px;font-size:10.5px;color:var(--mute);background:rgba(255,255,255,.03);white-space:nowrap}
.pulse-screen .pm-msg{margin:12px 0 0;font-size:13px;line-height:1.5;color:var(--mute)}
.pulse-screen .pm-price{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin:16px 0 14px}
.pulse-screen .pm-price small{display:block;margin-bottom:5px;font-size:11px;letter-spacing:.06em;color:var(--mute)}
.pulse-screen .pm-price b{display:block;font:600 clamp(30px,9vw,38px)/1 var(--disp);letter-spacing:-.01em;font-variant-numeric:tabular-nums}
.pulse-screen .pm-chg{flex:none;display:inline-flex;align-items:baseline;gap:4px;padding:5px 11px;border-radius:999px;border:1px solid var(--line);font-size:13px;font-weight:650;white-space:nowrap;font-variant-numeric:tabular-nums}
.pulse-screen .pm-chg small{margin:0;font-size:10.5px;font-weight:450;letter-spacing:0;opacity:.8;color:inherit}
.pulse-screen .pm-chg.up{color:var(--good);border-color:rgba(127,214,164,.35);background:rgba(127,214,164,.1)}
.pulse-screen .pm-chg.down{color:var(--bad);border-color:rgba(255,138,122,.35);background:rgba(255,138,122,.1)}
.pulse-screen .pm-grid{display:grid;grid-template-columns:1fr 1fr;gap:1px;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--line)}
.pulse-screen .pm-cell{background:var(--bg2);padding:12px 13px;min-width:0}
.pulse-screen .pm-cell small{display:block;font-size:11px;color:var(--mute)}
.pulse-screen .pm-cell b{display:block;margin-top:4px;font-size:15px;font-weight:600;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.pulse-screen .pm-cell b.small{font-size:13px}
.pulse-screen .pm-trend{margin-top:20px}
.pulse-screen .pm-trend-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.pulse-screen .pm-trend-head>b{font-size:13px;font-weight:600}
.pulse-screen .pm-range{display:flex;gap:6px;flex:none}
.pulse-screen .pm-range .chip{min-height:28px;padding:3px 11px;font-size:11.5px}
.pulse-screen .pm-chart{padding:2px 0 0}
.pulse-screen .pm-chart svg polygon{stroke:none}
.pulse-screen .pm-chart svg path{stroke-width:1}
.pulse-screen .pm-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:16px;padding-top:12px;border-top:1px solid var(--line);font-size:11.5px;color:var(--mute)}
.pulse-screen .pm-foot button,.pulse-screen .pev-foot button{color:var(--amber);font-size:12.5px;font-weight:600;padding:4px 2px}
.pulse-screen .pm-foot button[disabled]{opacity:.5}
.pulse-screen .pc-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 12px}
.pulse-screen .pc-toggle{display:flex;gap:6px;flex:none}
.pulse-screen .pc-toggle .chip{min-height:32px;padding:5px 13px;font-size:12.5px}
.pulse-screen .pc-cal{padding:16px;border-radius:18px}
.pulse-screen .pc-cal h4{margin:0 0 12px}
.pulse-screen .pc-cal h4 small{font:450 11.5px var(--body);color:var(--mute)}
.pulse-screen .pc-cal .cg span{padding:7px 0;font-size:13px}
.pulse-screen .pc-cal .cg span.ev{cursor:pointer}
.pulse-screen .pc-day{margin-top:12px;padding-top:12px;border-top:1px solid var(--line);font-size:13px;line-height:1.5}
.pulse-screen .pc-day p{margin:6px 0 0}
.pulse-screen .pc-day a{color:var(--amber);text-decoration:none}
.pulse-screen .pc-day span{color:var(--mute);font-size:12px}
.pulse-screen .pc-note{margin:12px 0 0;font-size:11.5px;line-height:1.5;color:var(--mute)}
.pulse-screen .pev-sub{margin:8px 0 12px;font-size:12px;line-height:1.5;color:var(--mute)}
.pulse-screen .pev-filters{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;margin:0 -16px;padding:0 16px 12px}
.pulse-screen .pev-filters::-webkit-scrollbar{display:none}
.pulse-screen .pev-filters .chip{flex:none;min-height:32px;padding:5px 12px;font-size:12.5px}
.pulse-screen .pev-row{display:grid;grid-template-columns:52px minmax(0,1fr);gap:14px;padding:15px 0;border-top:1px solid var(--line)}
.pulse-screen .pev-date{display:flex;flex-direction:column;align-items:center;justify-content:center;height:56px;border-radius:13px;border:1px solid rgba(242,162,77,.3);background:rgba(242,162,77,.09);color:var(--amber);line-height:1}
.pulse-screen .pev-date b{font:600 21px/1 var(--disp);font-variant-numeric:tabular-nums}
.pulse-screen .pev-date span{margin-top:5px;font-size:10px;font-weight:650;letter-spacing:.1em;text-transform:uppercase}
.pulse-screen .pev-date.tba b{font-size:14px;letter-spacing:.04em}
.pulse-screen .pev-body{min-width:0}
.pulse-screen .pev-body h3{margin:0;font-size:15px;font-weight:600;line-height:1.3;color:var(--fg);overflow-wrap:anywhere}
.pulse-screen .pev-meta{margin:6px 0 0;font-size:12.5px;line-height:1.5;color:var(--mute);overflow-wrap:anywhere}
.pulse-screen .pev-cat{display:inline-block;margin-right:8px;padding:1px 8px;border-radius:999px;border:1px solid var(--line);font-size:11px;color:var(--fg);vertical-align:1px}
.pulse-screen .pev-time{margin:4px 0 0;font-size:12.5px;line-height:1.45;color:var(--fg);font-variant-numeric:tabular-nums}
.pulse-screen .pev-acts{display:flex;flex-wrap:wrap;gap:7px;margin-top:11px}
.pulse-screen .pev-btn,.pulse-screen .pev-btn:visited{display:inline-flex;align-items:center;min-height:32px;padding:5px 12px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-size:12px;color:var(--fg);text-decoration:none}
.pulse-screen .pev-btn.pri,.pulse-screen .pev-btn.pri:visited{color:var(--amber);border-color:rgba(242,162,77,.45)}
.pulse-screen .pev-btn[disabled]{opacity:.55}
.pulse-screen .pev-reminder-set{color:var(--good);border-color:rgba(127,214,164,.35);background:rgba(127,214,164,.08);cursor:default}
.pulse-screen .pev-empty{padding:22px 4px;border-top:1px solid var(--line);text-align:center;font-size:13px;line-height:1.5;color:var(--mute)}
.pulse-screen .pev-empty b{display:block;margin-bottom:4px;color:var(--fg);font-size:14px}
.pulse-screen .pev-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:12px;border-top:1px solid var(--line);font-size:11.5px;color:var(--mute)}
.pulse-screen .pev-error{margin:10px 0 0;font-size:12px;line-height:1.5;color:var(--bad)}
.pulse-screen .pev-links{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}
.pulse-screen .pev-load{font-size:13px;color:var(--mute)}
`;

  function install(){
    try{
      if(typeof window.xPulse!=="function"||typeof window.pulseChart!=="function"||typeof PULSE_DATA==="undefined"||typeof S==="undefined")return;
      if(!document.getElementById("wallora-pulse-layout")){const st=document.createElement("style");st.id="wallora-pulse-layout";st.textContent=CSS;document.head.appendChild(st)}
      window.xPulse=pulseScreen;
      window.pulseLoad=pulseLoadMarket;
      window.pulseRenderMarket=renderMarket;
    }catch(err){console.warn("WALLORA Pulse layout not applied; default Pulse screen stays in use",err)}
  }
  if(document.readyState==="complete")install();else window.addEventListener("load",install,{once:true});
})();
