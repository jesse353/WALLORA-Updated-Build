(function(){
"use strict";
var morning=[
["Stop waiting to feel ready","The version of you who is ready may only exist on the other side of the first attempt. Begin while your hands are still shaking. Confidence can catch up.","You don't need permission to begin.","peaksB"],
["Your life is listening to your choices","Every day, your habits cast a vote for the person you are becoming. Make one choice today that your future self will thank you for.","Choose the future in front of you.","lonepine"],
["Do not abandon yourself to be accepted","You can be kind without betraying your boundaries. You can belong without making yourself smaller. The right spaces will not require your disappearance.","Keep your standards. Keep your heart.","dunes"],
["Your potential needs your participation","Dreams do not move because you admire them. Give one of yours an hour, a decision or an honest first step today.","Turn intention into evidence.","coast"],
["You are allowed to outgrow the old you","You do not owe yesterday's version of yourself a lifetime contract. Learn, change and move toward what is true now.","Growth will ask you to change.","celestial"],
["Discipline is self-respect in motion","Motivation comes and goes. The promise you keep to yourself when nobody is watching is what slowly changes your life.","Be someone you can rely on.","cosmos"],
["Stop measuring your beginning against their middle","You are seeing someone else's visible chapter, not the years, setbacks or unseen work behind it. Return your attention to your own next step.","Your timeline is not a verdict.","sakura"],
["Your silence should not cost you your truth","Speak clearly. Ask for what you need. Say no when you mean no. Peace built on self-erasure is too expensive.","Honesty is a form of courage.","surf"],
["You have survived every version of yesterday","Remember what once felt impossible and is now behind you. You are not entering today empty-handed; you are bringing proof of your resilience.","Carry the proof, not the fear.","skyline"],
["Make the difficult thing smaller","You do not need to conquer the whole mountain before breakfast. Find the next foothold and take it. Momentum is built one honest move at a time.","One deliberate move changes the day.","waterfall"],
["Your attention is your life in minutes","What repeatedly gets your focus gets a place in your future. Be careful what you feed with your time today.","Spend your attention like it matters.","peaksB"],
["You are not behind; you are becoming","A slower season can still be a meaningful season. Roots grow before branches show. Keep tending what matters.","Invisible growth is still growth.","coast"],
["Do not let fear make your decisions","Fear can offer information, but it does not deserve the steering wheel. Listen, assess, then choose from your values.","Let courage have the final word.","lonepine"],
["The standard is not perfection","The standard is returning: to the work, to your values, to the person you said you wanted to become. Begin again without the drama.","Return to what matters.","dunes"],
["You do not need to be chosen to begin","Stop waiting for the invitation, the applause or the perfect moment. Give your own idea a chance to exist.","Give yourself the first yes.","celestial"],
["Protect the dream from your excuses","Be honest about what is difficult, then be equally honest about what you can do. Your next step is probably smaller than your fear says.","Make one promise. Keep it.","cosmos"],
["Let your actions introduce you","You can explain your intentions all day. A small, consistent action will say more. Let today's choices speak clearly.","Make your effort visible to yourself.","sakura"],
["You can be soft and still be formidable","Kindness does not make you weak. Patience does not make you passive. You can move with compassion and refuse to be moved from your purpose.","Gentle is not the same as powerless.","surf"],
["Stop negotiating with what drains you","Not every opportunity deserves your yes. Not every opinion deserves a response. Make room for the things that return you to yourself.","Choose what deserves your energy.","skyline"],
["Your next chapter needs your honesty","Name what is no longer working. Name what you actually want. Clarity begins when you stop editing the truth for comfort.","Tell yourself the truth kindly.","waterfall"],
["You are capable of uncomfortable beginnings","New levels often feel awkward before they feel natural. Do not mistake unfamiliarity for inability.","Stay long enough to learn.","peaksB"],
["Build a life you do not need to escape","Make room for meaningful work, real rest, honest relationships and moments that are yours. Success should leave space for living.","Do not postpone your life.","lonepine"],
["The work counts before the applause","Keep developing the skill. Keep refining the idea. Keep showing up when the room is quiet. Recognition is not the only proof that something matters.","Let craft be its own reward.","dunes"],
["Your boundaries teach people how to meet you","You cannot control how everyone responds, but you can be clear about what you will accept and what you will protect.","Respect your own limits.","coast"],
["You are more than the worst thing you remember","A mistake can become a lesson without becoming your identity. Take responsibility, repair what you can and refuse to live inside one moment forever.","Learn without sentencing yourself.","sakura"],
["Make room for the person you keep imagining","That future self is not built in one dramatic moment. They are shaped by today's ordinary decisions, especially the ones nobody sees.","Act like your future matters today.","waterfall"],
["Do not confuse busy with becoming","A full day is not automatically a meaningful one. Pause long enough to ask whether your effort is taking you where you actually want to go.","Move with intention, not just urgency.","cosmos"],
["You can begin again without announcing it","No grand declaration is required. Quietly change the habit, make the call, open the document, take the walk. Let the new direction become real.","Let the change speak for itself.","skyline"],
["Give yourself evidence","When doubt gets loud, do not argue with it all day. Take one action that proves you are still capable of moving forward.","Create proof through action.","celestial"],
["Become someone your peace can live with","Ambition matters. So does the way you treat yourself and others while pursuing it. Build something meaningful without losing your humanity.","Win without losing yourself.","surf"]
];
var evening=[
["You do not have to earn your rest","Your worth did not rise with your productivity today, and it will not fall because something remains unfinished. Put the day down.","Rest is not a reward. It is a need.","lonepine"],
["Do not take tomorrow's fear to bed","You can make a plan, but you cannot live tomorrow tonight. Give your mind permission to leave some answers for the morning.","The next step can wait until daylight.","dunes"],
["Be honest about what hurt","You do not have to pretend the day was easy to prove you are strong. Acknowledge what hurt, learn what it can teach and let yourself breathe.","Honesty is allowed here.","coast"],
["You showed up with what you had","Maybe your energy was low. Maybe the plan changed. You still met the day with the resources available to you. That counts.","Give yourself a fair account of today.","waterfall"],
["Do not turn one bad day into a bad identity","A difficult decision, a missed goal or an awkward moment is an event, not your entire character. Take the lesson; leave the label.","You are bigger than this day.","peaksB"],
["Release the version of today you expected","The day you imagined and the day you lived may not match. You can grieve the difference without calling the whole day a failure.","Let reality be real, then let it rest.","cosmos"],
["You cannot heal while insulting yourself","Accountability can be firm without being cruel. Speak to yourself in a way that makes growth possible, not shame inevitable.","Correct yourself with compassion.","sakura"],
["Stop carrying conversations that are already over","You cannot rewrite every sentence or control how it was received. Keep the lesson, release the replay and return to the present.","You are allowed to stop rehearsing.","surf"],
["Your progress is not erased by a pause","Resting, slowing down or changing direction does not delete the work you have already done. You are still on your way.","A pause is not a disappearance.","skyline"],
["Some things are not yours to solve","You can care deeply and still recognise the limits of your control. Set down the weight that was never yours to carry alone.","Keep your care. Release the control.","dunes"],
["You deserve the kindness you keep giving away","Notice how gently you encourage the people you love. Tonight, let some of those words reach you too.","Include yourself in your compassion.","lonepine"],
["The unseen effort still happened","Nobody may have noticed the restraint, patience or courage it took to get through today. You noticed. Let that be enough.","Private progress is still progress.","peaksB"],
["You are allowed to change your mind","A choice made with yesterday's understanding does not have to imprison tomorrow's wiser self. Adjust without calling it weakness.","Wisdom sometimes looks like a new direction.","waterfall"],
["Do not let comparison steal your evening","You do not know the full cost of someone else's path. Come back to the life in your hands and the pace you can sustain.","Your life is not a competition.","celestial"],
["You can be disappointed and still be proud","Maybe it did not go as planned. You can feel that disappointment and still respect the courage it took to try.","Both feelings can be true.","cosmos"],
["Let the unfinished stay unfinished","There will always be another task, another message and another thing to improve. Choose a stopping point and honour it.","You are allowed to clock out.","sakura"],
["Forgive the person who was doing their best","You can wish you had handled something differently without punishing yourself all night. Learn, repair where possible and keep your dignity.","Growth does not require self-hatred.","surf"],
["You are not a machine built to produce","You need connection, silence, laughter, food, sleep and room to feel. Your humanity is not an interruption to your purpose.","Come back to yourself tonight.","skyline"],
["Let the small good thing count","Do not let one hard moment erase every quiet kindness, small win or breath of relief that also belonged to today.","The good deserves a place in the story.","coast"],
["Tomorrow does not need a perfect you","It only needs you willing to begin with what you know now. You can meet the next day as a person still learning.","You are allowed to be a work in progress.","lonepine"],
["You can stop proving your worth","To the world, to a person, to an old version of yourself. You do not need to exhaust yourself to deserve respect or belonging.","Your worth is not on trial.","dunes"],
["Let go of what you cannot redo","You can revisit a lesson without reliving the moment. The past can inform you; it does not need to occupy every quiet space.","Take the wisdom. Leave the replay.","cosmos"],
["You made it through a day you had never lived before","You navigated unknown moments with imperfect information. Give yourself credit for finding your way through them.","You handled more than you planned for.","peaksB"],
["Peace may require a decision","Sometimes rest begins when you stop checking, stop explaining or stop reopening the same wound. Choose one boundary that gives your mind room.","Protect the quiet you need.","waterfall"],
["You are allowed to be proud before the finish line","Do not postpone every kind word until you reach the final goal. Notice the discipline, honesty and courage already taking shape.","Celebrate who you are becoming.","celestial"],
["Not every silence means something is wrong","You do not have to fill every pause with worry or every unknown with a story. Let some things remain unanswered tonight.","Give uncertainty less room to speak.","sakura"],
["You can put the weight down without giving up","Resting tonight does not mean you have surrendered the goal. It means you intend to meet it with a clearer mind.","Recover. Then return.","surf"],
["Your story is still being written","This day is a paragraph, not the whole book. Do not let one difficult page convince you that the ending is already known.","There is still room for a different chapter.","skyline"],
["Be proud of the times you chose yourself","The boundary you held, the truth you spoke, the moment you walked away from what diminished you — those choices matter too.","Self-respect is progress.","coast"],
["Close the day without closing your hope","You may not have every answer. You may still have work to do. But tonight, let hope remain bigger than the uncertainty.","Tomorrow is another chance to choose well.","lonepine"]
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
 return '<section class="daily-card wl" aria-label="WALLORA Daily"><div class="daily-art wimg sc-'+esc(x.scene)+'"></div><div class="daily-shade"></div><div class="daily-inner"><div class="daily-top"><span class="daily-kicker">✦ WALLORA DAILY</span><span class="daily-date">'+dateLabel(d)+'</span></div><div class="daily-period">'+esc(x.label)+'</div><h3>'+esc(x.title)+'</h3><p>'+esc(x.body)+'</p><div class="daily-foot"><span><b>TODAY\'S REMINDER</b><em>'+esc(x.reminder)+'</em></span><button class="daily-save" data-daily-action="save">'+(saved(x.id)?"♥ Saved":"♡ Save")+'</button></div><div class="daily-signature">— WALLORA</div><button class="daily-open" data-daily-action="open">Read today\'s affirmation ›</button></div></section>';
}
function close(){var l=document.getElementById("layer");if(l){l.classList.remove("on");l.innerHTML="";}document.body.style.overflow="";}
function renderSaved(){var a=readFav();if(!a.length)return '<p class="daily-empty">Your saved affirmations will appear here.</p>';return a.map(function(x){return '<div class="daily-saved-row"><div><b>'+esc(x.title)+'</b><small>'+esc(x.label)+' · '+esc(x.date)+'</small><p>'+esc(x.body)+'</p></div><button data-daily-action="remove" data-daily-id="'+esc(x.id)+'">Remove</button><button data-daily-action="share-saved" data-daily-id="'+esc(x.id)+'">Share</button><button data-daily-action="wallpaper-saved" data-daily-id="'+esc(x.id)+'">Wallpaper</button></div>';}).join("");}
function open(tab){
 var x=getItem(),l=document.getElementById("layer");if(!l)return;
 l.innerHTML='<div class="back" data-daily-action="close"></div><div class="sheet sh daily-sheet" role="dialog" aria-modal="true"><div class="grab"></div><div class="daily-modal-head"><div><span class="daily-kicker">WALLORA DAILY</span><h3>A moment for you</h3></div><button class="daily-close" data-daily-action="close">×</button></div><div class="daily-tabs"><button class="'+(tab!=="saved"?"on":"")+'" data-daily-action="today">Today</button><button class="'+(tab==="saved"?"on":"")+'" data-daily-action="saved">Saved ('+readFav().length+')</button></div>'+(tab==="saved"?'<div class="daily-saved-list">'+renderSaved()+'</div>':'<div class="daily-detail wl"><div class="daily-art wimg sc-'+esc(x.scene)+'"></div><div class="daily-shade"></div><div class="daily-detail-content"><span class="daily-kicker">'+esc(x.label)+' · '+dateLabel(new Date(x.date+"T12:00:00"))+'</span><h2>'+esc(x.title)+'</h2><p>'+esc(x.body)+'</p><em>'+esc(x.reminder)+'</em><span class="daily-signature">— WALLORA</span></div></div><div class="daily-actions"><button class="btn o" data-daily-action="save">'+(saved(x.id)?"♥ Saved":"♡ Save")+'</button><button class="btn g" data-daily-action="share">Share</button><button class="btn p" data-daily-action="wallpaper">Create wallpaper</button></div><p class="daily-note">The affirmation changes with your local calendar day and switches to the evening reflection at 5:00 PM.</p>')+'</div>';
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
 g.strokeStyle="rgba(242,162,77,.5)";g.lineWidth=2;g.beginPath();g.moveTo(96,1480);g.lineTo(984,1480);g.stroke();g.fillStyle="#f2a24d";g.font="600 28px Arial";g.fillText("TODAY'S REMINDER",96,1550);g.fillStyle="#f7eee4";g.font="italic 38px Georgia";g.fillText(x.reminder,96,1625);g.fillStyle="#a99580";g.font="24px Arial";g.fillText(dateLabel(new Date(x.date+"T12:00:00")),96,1780);g.fillStyle="#f2a24d";g.font="italic 28px Georgia";g.fillText("— WALLORA",96,1840);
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