(function(){
"use strict";
var morning=[
["Begin where you are","You do not need a perfect plan to take the first step. Start with what you have, and let momentum meet you there.","A new beginning can be quiet.","peaksB"],
["Give yourself room to grow","You are allowed to learn slowly, change direction and become someone new. Growth does not need an audience.","Your pace is still progress.","lonepine"],
["Make today count gently","You can be ambitious without being hard on yourself. Choose one meaningful thing and give it your attention.","One good step is enough to begin.","dunes"],
["Trust the work you're doing","The effort nobody sees is still shaping you. Keep showing up for the things that matter.","Quiet consistency becomes strength.","coast"],
["You belong in the room","You do not have to shrink your ideas or wait until you feel fearless. Bring your whole self to what matters.","Take up your space with kindness.","celestial"],
["Progress over pressure","Today is not a race. Focus on the next honest step, not the distance left to travel.","Move forward without rushing yourself.","cosmos"],
["Let possibility in","A difficult chapter does not decide the whole story. Stay open to the good that can still find you.","There is more ahead than you can see.","sakura"],
["Choose courage in small ways","Courage can look like asking, trying again, setting a boundary or simply beginning.","Small brave choices add up.","surf"],
["Your ideas deserve daylight","Give the thought you've been carrying a little time and attention today. It may become something real.","Make room for what inspires you.","skyline"],
["You can start again","A reset is not a failure. Take what you learned, leave what you no longer need and begin again.","Today is another open door.","waterfall"],
["Be proud of the unseen","Every patient decision, every lesson and every time you kept going has brought you here.","Your effort matters, even quietly.","peaksB"],
["Make space for joy","Your goals matter, and so does the life you're living while you reach them. Let something simple make you smile today.","Joy belongs in the journey.","coast"],
["Keep faith with yourself","You have made it through uncertain days before. Meet this one with patience and a little more trust in yourself.","You are more capable than doubt suggests.","lonepine"],
["Do the next right thing","You do not need to solve everything today. Find the next useful action and give it your best.","Clarity often follows action.","dunes"],
["Let your own light lead","You do not need to copy someone else's timeline, style or definition of success. Your path can be your own.","There is room for your kind of brilliance.","celestial"],
["Be a beginner without shame","New things feel unfamiliar before they feel natural. Give yourself permission to practise.","Learning is proof that you're moving.","cosmos"],
["Protect your attention","Give your energy to what builds you, teaches you or brings you peace. Not everything deserves a place in your day.","Your focus is valuable.","sakura"],
["You are not starting from zero","You bring lessons, resilience and experience into every new attempt. Let that count.","Carry your lessons, not your limits.","surf"],
["Make today a little lighter","You can take your responsibilities seriously without carrying them harshly. Breathe, simplify and continue.","Gentleness is a strength.","skyline"],
["Stay curious","There are still ideas to discover, people to meet and versions of yourself to grow into.","Let curiosity open the next door.","waterfall"],
["Your voice has value","Say the thoughtful thing. Share the idea. Ask the question. Your perspective deserves to be part of the conversation.","Speak with honesty and confidence.","peaksB"],
["Consistency beats the perfect mood","You will not feel ready every day. Build a rhythm that can carry you when motivation is quiet.","Show up in a way you can sustain.","lonepine"],
["You can hold hope and reality","You can acknowledge what is hard while still believing that better days are possible.","Both honesty and hope can live here.","dunes"],
["Celebrate the small win","Notice what moved forward, even if it looks modest from the outside. Small wins are how bigger ones begin.","Give today's progress its credit.","coast"],
["Choose what helps you bloom","Spend a little time with the people, habits and ideas that help you feel more like yourself.","Grow toward what gives you life.","sakura"],
["You are allowed to take a pause","Rest is not falling behind. A thoughtful pause can help you return with clearer eyes.","Pause without guilt. Begin again with care.","waterfall"],
["Keep making things","Not every attempt needs to be perfect or public. Create because the process teaches you something.","Let practice make room for magic.","cosmos"],
["Meet the day with intention","Before the noise arrives, decide what deserves your best energy. Let that choice guide you.","Be deliberate with your day.","skyline"],
["You have permission to evolve","You can outgrow old plans and still honour the person who made them. Change can be a sign of life.","Become who the next chapter needs.","celestial"],
["There is strength in patience","Some things take longer because they are becoming something solid. Keep tending what matters.","Good things can grow quietly.","surf"]
];
var evening=[
["You did enough for today","Not every task needs to be finished tonight. Recognise what you carried, what you learned and what you managed to do.","Let today be complete.","lonepine"],
["Release what can wait","You do not have to take every unfinished thought into the night. Set down what can wait until tomorrow.","Rest is part of the work.","dunes"],
["Give yourself credit","Even if today was messy, you showed up for it. That effort deserves acknowledgement.","You made it through today.","coast"],
["Let the day soften","The world can wait a little. Breathe out, loosen your shoulders and allow yourself a quieter moment.","You deserve a gentle ending.","waterfall"],
["Progress happened today","Maybe it was a big step. Maybe it was simply not giving up. Either way, something in you kept moving.","Count the quiet victories too.","peaksB"],
["Tomorrow is not asking for you yet","You can prepare for tomorrow without living it tonight. Give this moment back to yourself.","Be here. Let tomorrow arrive later.","cosmos"],
["Be kind to the person you were today","You made choices with the energy and understanding you had. Learn what you can, then offer yourself compassion.","You are still learning. That's okay.","sakura"],
["Let gratitude find one small thing","A kind word, a finished task, a safe place to rest. One small good thing is worth noticing.","There was something worth keeping today.","surf"],
["You can try again tomorrow","A hard moment is not a permanent verdict. You can return with fresh perspective and a steadier heart.","Tomorrow offers another chance.","skyline"],
["Put down the comparison","Someone else's highlight reel cannot measure the life you are building. Come back to your own path.","Your journey is allowed to look different.","dunes"],
["Rest without earning it","You do not have to reach exhaustion to deserve a break. Your wellbeing matters before the last task is done.","You are worthy of rest, now.","lonepine"],
["Notice how far you've come","Think of something that once felt difficult and now feels familiar. You have been growing all along.","Give your growth a moment of recognition.","peaksB"],
["Let peace be productive","A calm mind is not wasted time. It gives you space to think, feel and begin again.","Quiet can be meaningful.","waterfall"],
["You are more than today's output","Your value is not a checklist, a number or a finished project. You matter beyond what you produce.","You are enough outside the work.","celestial"],
["Forgive the imperfect parts","You can own a mistake without becoming it. Take the lesson and leave the unnecessary weight.","Learn, release, and keep becoming.","cosmos"],
["Make room for tomorrow's hope","You may not know exactly how things will unfold. You can still give the future a little room to surprise you.","Good possibilities are still ahead.","sakura"],
["Let your mind unclench","The unanswered message, the unfinished plan and the uncertain outcome can wait while you rest.","You do not have to solve the night.","surf"],
["Today was one chapter","A single day cannot tell the whole story of your life. Let it be one page, not the final conclusion.","The story is still unfolding.","skyline"],
["Thank yourself for continuing","There were reasons to stop, and still you found a way to continue. Honour that resilience without demanding more tonight.","You kept going. That matters.","peaksB"],
["Choose a softer ending","You can close the day with a little kindness: a deep breath, a warm drink, a quiet thought.","End the day on your own terms.","lonepine"],
["You can be proud and still be growing","You do not need to be finished to appreciate who you are becoming.","Celebrate the person in progress.","dunes"],
["Release the need to have it all figured out","Some answers arrive after rest, distance and time. You can leave a few questions open tonight.","Uncertainty can wait beside you, not over you.","cosmos"],
["Let the good stay with you","Remember one moment that made you smile or feel understood. Let it have a little more space than the stress.","Keep a little light from today.","sakura"],
["You handled what you could","There were limits to your time, energy and control. You did what you could with what you had.","That is enough for tonight.","waterfall"],
["Tomorrow can begin simply","You do not need a grand restart. A clear mind and one small next step can be enough.","A fresh start can be simple.","coast"],
["Give yourself the same care you give others","You deserve patience, encouragement and understanding too. Let some of that care come back to you.","Include yourself in your kindness.","celestial"],
["The quiet work still counts","Not every meaningful thing comes with applause. The work you did in private still moved you forward.","Let your own recognition be enough.","surf"],
["You are allowed to feel everything","A good day can hold difficult feelings, and a difficult day can still contain something good. Make room for both.","Feel it without judging yourself.","skyline"],
["Let rest restore your perspective","You may see the problem differently after sleep, distance and a little gentleness.","Tomorrow may look clearer.","peaksB"],
["Close today with hope","Whatever this day held, you are still here, still learning and still able to begin again.","May tomorrow meet you gently.","lonepine"]
];
var KEY="wallora.daily.favorites.v1";
function esc(v){return String(v||"").replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function dateKey(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function dayNumber(d){return Math.floor((new Date(d.getFullYear(),d.getMonth(),d.getDate())-new Date(d.getFullYear(),0,0))/86400000);}
function getPeriod(d){return d.getHours()>=17||d.getHours()<5?"evening":"morning";}
function getItem(d,p){d=d||new Date();p=p||getPeriod(d);var pool=p==="evening"?evening:morning;var v=pool[(dayNumber(d)-1)%pool.length];return {id:dateKey(d)+":"+p,date:dateKey(d),period:p,label:p==="evening"?"EVENING REFLECTION":"MORNING AFFIRMATION",title:v[0],body:v[1],reminder:v[2],scene:v[3]};}
function readFav(){try{var v=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(v)?v:[];}catch(e){return [];}}
function saved(id){return readFav().some(function(x){return x.id===id;});}
function toggle(item){var a=readFav(),i=a.findIndex(function(x){return x.id===item.id;});if(i>=0)a.splice(i,1);else a.unshift(item);try{localStorage.setItem(KEY,JSON.stringify(a.slice(0,200)));return true;}catch(e){return false;}}
function dateLabel(d){return d.toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"}).toUpperCase();}
var lastRenderedId="";
function homeCard(){
 var x=getItem(),d=new Date(x.date+"T12:00:00");lastRenderedId=x.id;
 return '<section class="daily-card wl" aria-label="WALLORA Daily"><div class="daily-art wimg sc-'+esc(x.scene)+'"></div><div class="daily-shade"></div><div class="daily-inner"><div class="daily-top"><span class="daily-kicker">✦ WALLORA DAILY</span><span class="daily-date">'+dateLabel(d)+'</span></div><div class="daily-period">'+esc(x.label)+'</div><h3>'+esc(x.title)+'</h3><p>'+esc(x.body)+'</p><div class="daily-foot"><span><b>TODAY\'S REMINDER</b><em>'+esc(x.reminder)+'</em></span><button class="daily-save" data-daily-action="save">'+(saved(x.id)?"♥ Saved":"♡ Save")+'</button></div><button class="daily-open" data-daily-action="open">Read today\'s affirmation ›</button></div></section>';
}
function close(){var l=document.getElementById("layer");if(l){l.classList.remove("on");l.innerHTML="";}document.body.style.overflow="";}
function renderSaved(){var a=readFav();if(!a.length)return '<p class="daily-empty">Your saved affirmations will appear here.</p>';return a.map(function(x){return '<div class="daily-saved-row"><div><b>'+esc(x.title)+'</b><small>'+esc(x.label)+' · '+esc(x.date)+'</small><p>'+esc(x.body)+'</p></div><button data-daily-action="remove" data-daily-id="'+esc(x.id)+'">Remove</button><button data-daily-action="share-saved" data-daily-id="'+esc(x.id)+'">Share</button><button data-daily-action="wallpaper-saved" data-daily-id="'+esc(x.id)+'">Wallpaper</button></div>';}).join("");}
function open(tab){
 var x=getItem(),l=document.getElementById("layer");if(!l)return;
 l.innerHTML='<div class="back" data-daily-action="close"></div><div class="sheet sh daily-sheet" role="dialog" aria-modal="true"><div class="grab"></div><div class="daily-modal-head"><div><span class="daily-kicker">WALLORA DAILY</span><h3>A moment for you</h3></div><button class="daily-close" data-daily-action="close">×</button></div><div class="daily-tabs"><button class="'+(tab!=="saved"?"on":"")+'" data-daily-action="today">Today</button><button class="'+(tab==="saved"?"on":"")+'" data-daily-action="saved">Saved ('+readFav().length+')</button></div>'+(tab==="saved"?'<div class="daily-saved-list">'+renderSaved()+'</div>':'<div class="daily-detail wl"><div class="daily-art wimg sc-'+esc(x.scene)+'"></div><div class="daily-shade"></div><div class="daily-detail-content"><span class="daily-kicker">'+esc(x.label)+' · '+dateLabel(new Date(x.date+"T12:00:00"))+'</span><h2>'+esc(x.title)+'</h2><p>'+esc(x.body)+'</p><em>'+esc(x.reminder)+'</em></div></div><div class="daily-actions"><button class="btn o" data-daily-action="save">'+(saved(x.id)?"♥ Saved":"♡ Save")+'</button><button class="btn g" data-daily-action="share">Share</button><button class="btn p" data-daily-action="wallpaper">Create wallpaper</button></div><p class="daily-note">The affirmation changes with your local calendar day and switches to the evening reflection at 5:00 PM.</p>')+'</div>';
 l.classList.add("on");document.body.style.overflow="hidden";
}
function share(x){var t=x.title+"\n\n"+x.body+"\n\n"+x.reminder+"\n\n— WALLORA DAILY";if(navigator.share){navigator.share({title:"WALLORA DAILY",text:t}).catch(function(e){if(e.name!=="AbortError"&&navigator.clipboard)navigator.clipboard.writeText(t);});}else if(navigator.clipboard){navigator.clipboard.writeText(t);toast("Affirmation copied");}else toast("Sharing is unavailable here");}
function toast(m){var t=document.getElementById("toastbox");if(t){t.innerHTML='<div class="toast" role="status">'+esc(m)+'</div>';setTimeout(function(){t.innerHTML="";},2500);}}
function refreshHomeCard(force){var host=document.querySelector(".daily-card"),x=getItem();if(host&&(force||x.id!==lastRenderedId))host.outerHTML=homeCard();}
function wallpaper(x){
 var c=document.createElement("canvas");c.width=1080;c.height=1920;var g=c.getContext("2d"),bg=g.createLinearGradient(0,0,1080,1920);bg.addColorStop(0,"#17100b");bg.addColorStop(.52,"#382317");bg.addColorStop(1,"#090807");g.fillStyle=bg;g.fillRect(0,0,1080,1920);
 var glow=g.createRadialGradient(820,390,20,820,390,850);glow.addColorStop(0,"rgba(226,121,42,.5)");glow.addColorStop(1,"rgba(226,121,42,0)");g.fillStyle=glow;g.fillRect(0,0,1080,1200);
 g.fillStyle="#f2a24d";g.font="600 34px Georgia";g.fillText("✦ WALLORA DAILY",96,190);g.fillStyle="#c6ad96";g.font="28px Arial";g.fillText(x.label,96,260);
 g.fillStyle="#f7eee4";g.font="bold 76px Georgia";var lines=[],line="";x.title.split(" ").forEach(function(w){var t=line?line+" "+w:w;if(g.measureText(t).width>880&&line){lines.push(line);line=w;}else line=t;});if(line)lines.push(line);var y=560;lines.forEach(function(t){g.fillText(t,96,y);y+=94;});
 g.fillStyle="#e7d8c9";g.font="38px Arial";var bl=[],bline="";x.body.split(" ").forEach(function(w){var t=bline?bline+" "+w:w;if(g.measureText(t).width>860&&bline){bl.push(bline);bline=w;}else bline=t;});if(bline)bl.push(bline);y+=80;bl.forEach(function(t){g.fillText(t,96,y);y+=58;});
 g.strokeStyle="rgba(242,162,77,.5)";g.lineWidth=2;g.beginPath();g.moveTo(96,1480);g.lineTo(984,1480);g.stroke();g.fillStyle="#f2a24d";g.font="600 28px Arial";g.fillText("TODAY'S REMINDER",96,1550);g.fillStyle="#f7eee4";g.font="italic 38px Georgia";g.fillText(x.reminder,96,1625);g.fillStyle="#a99580";g.font="24px Arial";g.fillText(dateLabel(new Date(x.date+"T12:00:00")),96,1780);
 var a=document.createElement("a");a.download="wallora-daily-"+x.date+".png";a.href=c.toDataURL("image/png");a.click();toast("Your affirmation wallpaper is ready");
}
document.addEventListener("click",function(e){
 var b=e.target.closest("[data-daily-action]");if(!b)return;var a=b.dataset.dailyAction,x=getItem();
 if(a==="close"){e.preventDefault();close();}
 else if(a==="open"||a==="today"){e.preventDefault();open("today");}
 else if(a==="saved"){e.preventDefault();open("saved");}
 else if(a==="save"){e.preventDefault();toggle(x);refreshHomeCard(true);open("today");}
 else if(a==="share"){e.preventDefault();share(x);}
 else if(a==="wallpaper"){e.preventDefault();wallpaper(x);}
 else if(a==="remove"||a==="share-saved"||a==="wallpaper-saved"){e.preventDefault();var v=readFav().find(function(z){return z.id===b.dataset.dailyId;});if(!v)return;if(a==="remove"){toggle(v);refreshHomeCard(true);open("saved");}else if(a==="share-saved")share(v);else wallpaper(v);}
});
window.WalloraDaily={homeCard:homeCard,open:open,current:getItem,period:getPeriod};
setInterval(function(){refreshHomeCard(false);},30000);
document.addEventListener("visibilitychange",function(){if(!document.hidden)refreshHomeCard(false);});
})();