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
              <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:7px"><a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;color:var(--amber);font-size:12px;padding:5px 8px;border:1px solid var(--line);border-radius:999px">Event details ↗</a><button type="button" data-event-calendar="${esc(e.id||"")}" data-event-title="${esc(e.title)}" data-event-start="${esc(e.startAt||"")}" data-event-end="${esc(e.endAt||"")}" data-event-place="${esc(e.place||"")}" style="display:inline-flex;align-items:center;color:var(--fg);font-size:12px;padding:5px 9px;border:1px solid var(--line);border-radius:999px">＋ Add to calendar</button>${e.startAt&&e.id?'<button type="button" data-event-reminder="'+esc(e.id)+'" data-event-title="'+esc(e.title)+'" data-event-start="'+esc(e.startAt)+'" data-event-end="'+esc(e.endAt||"")+'" data-event-place="'+esc(e.place||"")+'" data-event-url="'+esc(e.url||"")+'" style="display:inline-flex;align-items:center;color:var(--fg);font-size:12px;padding:5px 9px;border:1px solid var(--line);border-radius:999px">◷ Remind me</button>':''}</div>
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
    root.addEventListener("click",async e=>{
      const reminder=e.target.closest("[data-event-reminder]");
      if(reminder){
        const b=reminder;b.disabled=true;b.textContent="Saving…";
        const event={id:b.dataset.eventReminder,title:b.dataset.eventTitle,startAt:b.dataset.eventStart,endAt:b.dataset.eventEnd,place:b.dataset.eventPlace,url:b.dataset.eventUrl};
        const choice=window.prompt("Remind me before this event starts: enter 10, 30 or 60 minutes.","10");
        if(choice===null){b.disabled=false;b.textContent="◷ Remind me";return}
        const minutes=Number(choice);
        if(![10,30,60].includes(minutes)){alert("Choose 10, 30 or 60 minutes.");b.disabled=false;b.textContent="◷ Remind me";return}
        try{await window.WalloraPush.saveEventReminder(event,minutes);b.textContent="✓ Reminder saved"}
        catch(error){alert(error.message||"Could not save reminder.");b.disabled=false;b.textContent="◷ Remind me"}
        return;
      }
      const calendar=e.target.closest("[data-event-calendar]");if(calendar){addToCalendar(calendar);return}
      const f=e.target.closest("[data-event-filter]");if(f){filter=f.dataset.eventFilter;const c=read();render(c?.data||{events:[]});return}
      if(e.target.closest("[data-events-refresh]"))refresh(true);
    });
    refresh(false);
  }
  window.WALLORA_EVENTS={mount,refresh:()=>refresh(true)};
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh(false)});
  setInterval(()=>{if(!document.hidden)refresh(false)},MAX_AGE);
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
