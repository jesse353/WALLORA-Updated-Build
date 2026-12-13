(() => {
  const API="/api/solana-events";
  const CACHE="wallora.solana.events.v1";
  const MAX_AGE=15*60*1000;
  let busy=false, filter="All";
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const read=()=>{try{return JSON.parse(localStorage.getItem(CACHE)||"null")}catch(_){return null}};
  const save=v=>{try{localStorage.setItem(CACHE,JSON.stringify(v))}catch(_){}};
  const dateLabel=v=>v?new Date(v).toLocaleString([], {weekday:"short",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}):"Date shown on event page";
  function render(data,error,stale=false){
    const root=document.getElementById("solana-events"); if(!root)return;
    const events=Array.isArray(data?.events)?data.events:[];
    const cats=["All","Conference","Hackathon","Workshop","Community","Network"];
    const visible=events.filter(e=>filter==="All"||e.category===filter);
    root.innerHTML=`
      <div class="msg" style="margin-top:14px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <b>VERIFIED SOLANA EVENTS</b>
          <span class="chip" style="min-height:24px;padding:2px 8px;font-size:10px;cursor:default">${stale?"Saved feed":"Official Solana calendar"}</span>
        </div>
        <p class="note" style="margin:7px 0 10px">Event links are collected from Solana Foundation's public Luma calendar. Dates appear only when the event listing publishes a verifiable date; otherwise open the organiser's page. Times are shown in your device timezone.</p>
        <div class="seg" style="margin:0 0 12px;gap:6px;flex-wrap:wrap">${cats.map(c=>`<button class="chip ${filter===c?"on":""}" data-event-filter="${c}" style="min-height:30px;padding:4px 9px;font-size:11px">${c}</button>`).join("")}</div>
        ${visible.length?visible.map(e=>`
          <div class="evr" style="align-items:flex-start">
            <span class="evd" style="min-width:76px;white-space:normal">${esc(e.startAt?new Date(e.startAt).toLocaleDateString([],{month:"short",day:"numeric"}):"TBA")}</span>
            <span style="min-width:0;flex:1">
              <b>${esc(e.title)}</b>
              <small>${esc(e.category)} · ${esc(e.place||"Location on event page")} · ${esc(dateLabel(e.startAt))}</small>
              <a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;color:var(--amber);font-size:12px;margin-top:5px">View official event ↗</a>
            </span>
          </div>`).join(""):`<div class="empty" style="padding:16px"><b>No ${filter==="All"?"upcoming":filter.toLowerCase()} events found</b>Try another filter or open the official calendar below.</div>`}
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;flex-wrap:wrap">
          <small style="color:var(--mute)">Checked ${data?.checkedAt?new Date(data.checkedAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):"—"} · refreshes every 15 minutes</small>
          <button data-events-refresh style="color:var(--amber);font-size:12px">Refresh events</button>
        </div>
        ${error?'<p class="note" style="margin-bottom:0">'+esc(error)+'</p>':""}
        <div class="seg" style="margin-top:12px">
          <a class="chip" href="https://luma.com/calendar/cal-J8WZ4jDbwzD9TWi" target="_blank" rel="noopener noreferrer">Solana Foundation calendar ↗</a>
          <a class="chip" href="https://hackathons.solana.com/" target="_blank" rel="noopener noreferrer">Solana hackathons ↗</a>
        </div>
      </div>`;
    const grid=document.querySelector(".cal .cg");
    if(grid){
      grid.querySelectorAll("[data-cal-day]").forEach(cell=>{cell.classList.remove("ev");cell.removeAttribute("title")});
      const today=new Date();
      const byDay=new Map();
      events.forEach(event=>{if(!event.startAt)return;const d=new Date(event.startAt);if(d.getFullYear()===today.getFullYear()&&d.getMonth()===today.getMonth()){const day=d.getDate();byDay.set(day,[...(byDay.get(day)||[]),event.title])}});
      byDay.forEach((titles,day)=>{const cell=grid.querySelector("[data-cal-day=\""+day+"\"]");if(cell){cell.classList.add("ev");cell.title=titles.join(" · ")}});
    }
  }
  async function refresh(force=false){
    if(busy)return;const cached=read(),root=document.getElementById("solana-events");if(!root)return;
    if(!force&&cached&&Date.now()-cached.savedAt<MAX_AGE){render(cached.data);return}
    busy=true;if(!cached)root.innerHTML='<div class="msg">Loading verified Solana event listings…</div>';
    try{
      const r=await fetch(API,{headers:{accept:"application/json"}});
      const data=await r.json();if(!r.ok||!data.success)throw new Error(data.error||"Official event feed is temporarily unavailable.");
      save({data,savedAt:Date.now()});render(data);
    }catch(e){if(cached?.data)render(cached.data,e.message,true);else render({events:[],checkedAt:null},e.message)}
    finally{busy=false}
  }
  function mount(){
    const root=document.getElementById("solana-events");if(!root||root.dataset.bound)return;
    root.dataset.bound="1";
    root.addEventListener("click",e=>{
      const f=e.target.closest("[data-event-filter]");if(f){filter=f.dataset.eventFilter;const c=read();render(c?.data||{events:[]});return}
      if(e.target.closest("[data-events-refresh]"))refresh(true);
    });
    refresh(false);
  }
  window.WALLORA_EVENTS={mount,refresh:()=>refresh(true)};
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
