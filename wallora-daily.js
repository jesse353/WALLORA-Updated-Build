(function(){
"use strict";
var content=window.WALLORA_DAILY_CONTENT||{};
var morning=content.morning||[];
var evening=content.evening||[];
var KEY="wallora.daily.favorites.v1";
function esc(v){return String(v||"").replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function dateKey(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function dayNumber(d){return Math.floor((new Date(d.getFullYear(),d.getMonth(),d.getDate())-new Date(d.getFullYear(),0,0))/86400000);}
function getPeriod(d){return d.getHours()>=17||d.getHours()<5?"evening":"morning";}
var MONTHLY_KEY="wallora.daily.monthly-editions.v1";
function monthKey(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");}
function monthSeed(key){var h=2166136261;for(var i=0;i<key.length;i++){h^=key.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function monthlyEdition(d){
 var key=monthKey(d),store={};try{store=JSON.parse(localStorage.getItem(MONTHLY_KEY)||"{}")||{};}catch(e){}
 if(store[key])return store[key];
 var seed=monthSeed(key),make=function(pool,period){
  var a=pool.map(function(v,i){return {i:i,v:v};});
  for(var i=a.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;var j=seed%(i+1),t=a[i];a[i]=a[j];a[j]=t;}
  return a.map(function(x,n){return {id:key+":"+period+":"+n,sourceIndex:x.i,title:x.v[0],body:x.v[1],reminder:x.v[2],scene:x.v[3]};});
 };
 var edition={key:key,label:d.toLocaleDateString(undefined,{month:"long",year:"numeric"}),createdAt:new Date().toISOString(),morning:make(morning,"morning"),evening:make(evening,"evening")};
 store[key]=edition;
 try{var keys=Object.keys(store).sort();while(keys.length>24){delete store[keys.shift()];}localStorage.setItem(MONTHLY_KEY,JSON.stringify(store));}catch(e){}
 return edition;
}
function getMonthlyArchive(){try{var s=JSON.parse(localStorage.getItem(MONTHLY_KEY)||"{}")||{};return Object.keys(s).sort().reverse().map(function(k){return s[k];});}catch(e){return [];}}
function getItem(d,p){d=d||new Date();p=p||getPeriod(d);var edition=monthlyEdition(d),pool=p==="evening"?edition.evening:edition.morning;var v=pool[(d.getDate()-1)%pool.length]||pool[0];return {id:dateKey(d)+":"+p,date:dateKey(d),period:p,edition:edition.key,editionLabel:edition.label,label:p==="evening"?"EVENING REFLECTION":"MORNING AFFIRMATION",title:v.title,body:v.body,reminder:v.reminder,scene:v.scene};}
function readFav(){try{var v=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(v)?v:[];}catch(e){return [];}}
function saved(id){return readFav().some(function(x){return x.id===id;});}
function toggle(item){var a=readFav(),i=a.findIndex(function(x){return x.id===item.id;});if(i>=0)a.splice(i,1);else a.unshift(item);try{localStorage.setItem(KEY,JSON.stringify(a.slice(0,200)));return true;}catch(e){return false;}}
function dateLabel(d){return d.toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"}).toUpperCase();}
var lastRenderedId="";
function homeCard(){
 var x=getItem(),d=new Date(x.date+"T12:00:00");lastRenderedId=x.id;
 return '<section class="daily-card wl" aria-label="WALLORA Daily"><div class="daily-art wimg sc-'+esc(x.scene)+'"></div><div class="daily-shade"></div><div class="daily-inner"><div class="daily-top"><span class="daily-kicker">✦ WALLORA DAILY</span><span class="daily-date">'+dateLabel(d)+'</span></div><div class="daily-period">'+esc(x.label)+'</div><h3>'+esc(x.title)+'</h3><p>'+esc(x.body)+'</p><div class="daily-foot"><span><b>TODAY\'S REMINDER</b><em>'+esc(x.reminder)+'</em></span><button class="daily-save" data-daily-action="save">'+(saved(x.id)?"♥ Saved":"♡ Save")+'</button></div><div class="daily-signature">— WALLORA</div><button class="daily-open" data-daily-action="open">Read today\'s affirmation ›</button></div></section>';
}
function close(){var l=document.getElementById("layer");if(l){l.classList.remove("on");l.innerHTML="";}document.body.style.overflow="";}
function renderSaved(){var a=readFav();if(!a.length)return '<p class="daily-empty">Your saved affirmations will appear here.</p>';return a.map(function(x){return '<div class="daily-saved-row"><div><b>'+esc(x.title)+'</b><small>'+esc(x.label)+' · '+esc(x.date)+'</small><p>'+esc(x.body)+'</p></div><button data-daily-action="remove" data-daily-id="'+esc(x.id)+'">Remove</button><button data-daily-action="share-saved" data-daily-id="'+esc(x.id)+'">Share</button><button data-daily-action="wallpaper-saved" data-daily-id="'+esc(x.id)+'">Wallpaper</button></div>';}).join("");}
function open(tab){
 var x=getItem(),l=document.getElementById("layer");if(!l)return;
 l.innerHTML='<div class="back" data-daily-action="close"></div><div class="sheet sh daily-sheet" role="dialog" aria-modal="true"><div class="grab"></div><div class="daily-modal-head"><div><span class="daily-kicker">WALLORA DAILY</span><h3>A moment for you</h3></div><button class="daily-close" data-daily-action="close">×</button></div><div class="daily-tabs"><button class="'+(tab!=="saved"?"on":"")+'" data-daily-action="today">Today</button><button class="'+(tab==="saved"?"on":"")+'" data-daily-action="saved">Saved ('+readFav().length+')</button></div>'+(tab==="saved"?'<div class="daily-saved-list">'+renderSaved()+'</div>':'<div class="daily-detail wl"><div class="daily-art wimg sc-'+esc(x.scene)+'"></div><div class="daily-shade"></div><div class="daily-detail-content"><span class="daily-kicker">'+esc(x.label)+' · '+dateLabel(new Date(x.date+"T12:00:00"))+'</span><h2>'+esc(x.title)+'</h2><p>'+esc(x.body)+'</p><em>'+esc(x.reminder)+'</em><span class="daily-signature">— WALLORA</span></div></div><div class="daily-actions"><button class="btn g" data-daily-action="reminders">Enable daily reminders</button><button class="btn o" data-daily-action="save">'+(saved(x.id)?"♥ Saved":"♡ Save")+'</button><button class="btn g" data-daily-action="share">Share</button><button class="btn p" data-daily-action="wallpaper">Create wallpaper</button></div><div class="daily-reminder-settings"><div><label>Morning reminder <input type="time" step="300" data-daily-time="morning" value="08:00"></label><label>Evening reminder <input type="time" step="300" data-daily-time="evening" value="20:00"></label></div><button class="btn g" data-daily-action="save-reminder-times">Save reminder times</button></div><p class="daily-note">Choose your local delivery times. WALLORA sends the daily affirmation or evening reflection to your Lock Screen and Notification Centre.</p>')+'</div>';
 l.classList.add("on");document.body.style.overflow="hidden";
 if(tab!=="saved"&&window.WalloraPush&&window.WalloraPush.getDailyPreferences){window.WalloraPush.getDailyPreferences().then(function(v){var b=l.querySelector("[data-daily-action=reminders]");if(b)b.textContent=v.enabled?"Daily reminders: On":"Enable daily reminders";var m=l.querySelector("[data-daily-time=morning]"),e=l.querySelector("[data-daily-time=evening]");if(m)m.value=v.morningTime||"08:00";if(e)e.value=v.eveningTime||"20:00";}).catch(function(){});}
}
var pendingShare=null;
function chooseShare(anchor,x){
 pendingShare=x;
 document.querySelectorAll(".daily-share-choices").forEach(function(n){n.remove();});
 anchor.insertAdjacentHTML("afterend",'<div class="daily-share-choices" role="group" aria-label="Choose image format"><span>Choose image format</span><button class="btn o" data-daily-action="share-format" data-daily-format="card">WALLORA Daily Card · Web</button><button class="btn g" data-daily-action="share-format" data-daily-format="portrait">Portrait Wallpaper · 9:16</button></div>');
}
function share(x,format){
 var c=wallpaperCanvas(x,format),url=c.toDataURL("image/png"),parts=url.split(","),raw=atob(parts[1]),bytes=new Uint8Array(raw.length);
 for(var i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 var file=new File([bytes],"wallora-daily-"+(format==="card"?"web-card":"portrait")+"-"+x.date+".png",{type:"image/png"});
 if(typeof navigator.share==="function"&&(!navigator.canShare||navigator.canShare({files:[file]}))){
  navigator.share({files:[file],title:"WALLORA DAILY"}).then(function(){toast("WALLORA Daily image shared");}).catch(function(e){if(e.name!=="AbortError"){downloadDailyImage(url,x.date,format);toast("Image saved. Attach the PNG in your chosen app.");}});
 }else{downloadDailyImage(url,x.date,format);toast("Image saved. Attach the PNG in your chosen app.");}
}
function downloadDailyImage(url,date,format){var a=document.createElement("a");a.download="wallora-daily-"+(format==="card"?"web-card":"portrait")+"-"+date+".png";a.href=url;a.click();}

function toast(m){var t=document.getElementById("toastbox");if(t){t.innerHTML='<div class="toast" role="status">'+esc(m)+'</div>';setTimeout(function(){t.innerHTML="";},2500);}}
function refreshHomeCard(force){var host=document.querySelector(".daily-card"),x=getItem();if(host&&(force||x.id!==lastRenderedId))host.outerHTML=homeCard();}
function wallpaperCanvas(x,format){
 var card=format==="card",w=card?1600:1080,h=card?900:1920,c=document.createElement("canvas");c.width=w;c.height=h;
 var g=c.getContext("2d"),bg=g.createLinearGradient(0,0,w,h);bg.addColorStop(0,"#17100b");bg.addColorStop(.52,"#382317");bg.addColorStop(1,"#090807");g.fillStyle=bg;g.fillRect(0,0,w,h);
 var glow=g.createRadialGradient(card?1220:820,card?210:390,20,card?1220:820,card?210:390,850);glow.addColorStop(0,"rgba(226,121,42,.5)");glow.addColorStop(1,"rgba(226,121,42,0)");g.fillStyle=glow;g.fillRect(0,0,w,h);
 var left=card?112:96,max=card?1376:888;
 g.fillStyle="#f2a24d";g.font=card?"600 34px Georgia":"600 30px Georgia";g.fillText("✦ WALLORA DAILY",left,card?86:190);
 g.fillStyle="#c6ad96";g.font=card?"27px Arial":"26px Arial";g.fillText(x.label,left,card?132:260);
 function linesFor(text,font){g.font=font;var out=[],line="";String(text||"").trim().split(/\s+/).filter(Boolean).forEach(function(word){var test=line?line+" "+word:word;if(line&&g.measureText(test).width>max){out.push(line);line=word;}else line=test;});if(line)out.push(line);return out;}
 if(card){
  var scale=1,layout;
  for(;scale>=.38;scale-=.02){
   var tf=Math.round(72*scale),bf=Math.round(38*scale),rf=Math.round(31*scale);
   var titleLines=linesFor(x.title,"bold "+tf+"px Georgia"),bodyLines=linesFor(x.body,bf+"px Arial"),remLines=linesFor(x.reminder,"italic "+rf+"px Georgia");
   var titleH=tf*1.16,bodyH=bf*1.38,remH=rf*1.3;
   var total=titleLines.length*titleH+24+bodyLines.length*bodyH+26+38+24+remLines.length*remH;
   if(total<=500){layout={tf:tf,bf:bf,rf:rf,titleLines:titleLines,bodyLines:bodyLines,remLines:remLines,titleH:titleH,bodyH:bodyH,remH:remH,total:total};break;}
  }
  if(!layout){var tf=25,bf=19,rf=18;layout={tf:tf,bf:bf,rf:rf,titleLines:linesFor(x.title,"bold "+tf+"px Georgia"),bodyLines:linesFor(x.body,bf+"px Arial"),remLines:linesFor(x.reminder,"italic "+rf+"px Georgia"),titleH:29,bodyH:25,remH:23};}
  var y=Math.max(235,Math.round((760-layout.total)/2));
  function drawCardLines(arr,font,color,lineH){g.font=font;g.fillStyle=color;arr.forEach(function(t){g.fillText(t,left,y);y+=lineH;});}
  drawCardLines(layout.titleLines,"bold "+layout.tf+"px Georgia","#f7eee4",layout.titleH);
  y+=24;drawCardLines(layout.bodyLines,layout.bf+"px Arial","#e7d8c9",layout.bodyH);
  y+=26;var ruleY=y;g.strokeStyle="rgba(242,162,77,.5)";g.lineWidth=2;g.beginPath();g.moveTo(left,ruleY);g.lineTo(1488,ruleY);g.stroke();
  y=ruleY+38;g.fillStyle="#f2a24d";g.font="600 22px Arial";g.fillText("TODAY'S REMINDER",left,y);y+=32;
  drawCardLines(layout.remLines,"italic "+layout.rf+"px Georgia","#f7eee4",layout.remH);
 }else{
  function wrap(text,font,lineHeight,startY,color){var arr=linesFor(text,font);g.font=font;g.fillStyle=color;var y=startY;arr.forEach(function(t){g.fillText(t,left,y);y+=lineHeight;});return y;}
  var y=wrap(x.title,"bold 76px Georgia",94,560,"#f7eee4");
  y+=80;y=wrap(x.body,"38px Arial",58,y,"#e7d8c9");
  var ruleY=Math.max(1480,Math.min(h-360,y+55));
  g.strokeStyle="rgba(242,162,77,.5)";g.lineWidth=2;g.beginPath();g.moveTo(left,ruleY);g.lineTo(984,ruleY);g.stroke();
  g.fillStyle="#f2a24d";g.font="600 25px Arial";g.fillText("TODAY'S REMINDER",left,ruleY+65);
  wrap(x.reminder,"italic 38px Georgia",48,ruleY+120,"#f7eee4");
 }
 g.fillStyle="#a99580";g.font=card?"20px Arial":"22px Arial";g.fillText(dateLabel(new Date(x.date+"T12:00:00")),left,h-(card?48:86));
 g.fillStyle="#f2a24d";g.font=card?"italic 24px Georgia":"italic 26px Georgia";g.fillText("— WALLORA",left,h-(card?18:42));
 return c;
}
function wallpaper(x){var c=wallpaperCanvas(x,"portrait");downloadDailyImage(c.toDataURL("image/png"),x.date,"portrait");toast("Your affirmation wallpaper is ready");}
document.addEventListener("click",function(e){
 var b=e.target.closest("[data-daily-action]");if(!b)return;var a=b.dataset.dailyAction,x=getItem();
 if(a==="close"){e.preventDefault();close();}
 else if(a==="open"||a==="today"){e.preventDefault();open("today");}
 else if(a==="saved"){e.preventDefault();open("saved");}
 else if(a==="save"){e.preventDefault();toggle(x);refreshHomeCard(true);open("today");}
 else if(a==="reminders"){e.preventDefault();var rb=b;if(!window.WalloraPush){toast("Notifications are still loading. Try again shortly.");return;}rb.disabled=true;window.WalloraPush.getDailyPreferences().then(function(v){return window.WalloraPush.setDailyReminders(!v.enabled);}).then(function(v){rb.textContent=v.enabled?"Daily reminders: On":"Enable daily reminders";toast(v.enabled?"Daily morning and evening reminders enabled":"Daily reminders paused");}).catch(function(err){toast(err.message||"Could not update reminders");}).finally(function(){rb.disabled=false;});}
 else if(a==="save-reminder-times"){e.preventDefault();if(!window.WalloraPush||!window.WalloraPush.saveDailyPreferences){toast("Notifications are still loading. Try again shortly.");return;}var m=document.querySelector("[data-daily-time=morning]"),v=document.querySelector("[data-daily-time=evening]");if(!m||!v||!m.value||!v.value){toast("Choose both reminder times first.");return;}b.disabled=true;window.WalloraPush.saveDailyPreferences({morningTime:m.value,eveningTime:v.value}).then(function(){toast("WALLORA Daily reminder times saved.");}).catch(function(err){toast(err.message||"Could not save reminder times.");}).finally(function(){b.disabled=false;});}
 else if(a==="share"){e.preventDefault();chooseShare(b,x);}
 else if(a==="share-format"){e.preventDefault();var fmt=b.dataset.dailyFormat||"portrait",item=pendingShare;pendingShare=null;document.querySelectorAll(".daily-share-choices").forEach(function(n){n.remove();});if(item)share(item,fmt);}
 else if(a==="wallpaper"){e.preventDefault();wallpaper(x);}
 else if(a==="remove"||a==="share-saved"||a==="wallpaper-saved"){e.preventDefault();var v=readFav().find(function(z){return z.id===b.dataset.dailyId;});if(!v)return;if(a==="remove"){toggle(v);refreshHomeCard(true);open("saved");}else if(a==="share-saved")chooseShare(b,v);else wallpaper(v);}
});
window.WalloraDaily={homeCard:homeCard,open:open,current:getItem,period:getPeriod,monthlyEdition:monthlyEdition,monthlyArchive:getMonthlyArchive};
setInterval(function(){refreshHomeCard(false);},30000);
document.addEventListener("visibilitychange",function(){if(!document.hidden)refreshHomeCard(false);});
})();