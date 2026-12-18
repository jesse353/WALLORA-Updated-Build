(function(){
"use strict";
var morning=[
["Your excuses know your dreams","Every day you delay, your reasons get more familiar and your potential stays untouched. You do not need a perfect moment. You need one honest move.","Stop explaining the delay. Start the work.","peaksB"],
["Become difficult to distract","Your attention is being spent whether you choose where it goes or not. Give your best hours to something that deserves your future.","Guard your focus like your future depends on it.","lonepine"],
["Nobody is coming to live your life","The decision, the discipline and the difficult first step are yours. That is not a burden; it is the power to change your direction.","Take responsibility. Take your power back.","dunes"],
["Your future is built in ordinary minutes","The life you imagine is shaped by what you repeatedly do when the day feels unremarkable. Make today's ordinary minutes count.","Small actions are writing your next chapter.","coast"],
["Stop negotiating with your potential","You already know one thing you need to begin, practise or finish. Stop waiting for a stronger mood to do what matters.","Let action answer the doubt.","celestial"],
["Discipline will take you where moods cannot","You will not always feel inspired. Build a standard that survives an inconvenient day, a quiet room and a tired mind.","Keep the promise after the feeling fades.","cosmos"],
["You are not running out of time","Panic makes every path look urgent. Choose a direction, work it with patience and stop treating your life like a countdown.","Move with purpose, not panic.","sakura"],
["Your comfort zone has a cost","Every time you avoid the necessary discomfort, you pay with the possibility of what could have changed. Choose the harder useful thing.","Do what expands you.","surf"],
["Think bigger. Execute smaller.","A massive vision can freeze you if you stare at the whole distance. Break it into a step so clear you can take it today.","Make the next move undeniable.","skyline"],
["You owe your talent some effort","Potential is not a finished achievement. Give your ability structure, repetition and the patience to become excellent.","Practise until your ability has proof.","waterfall"],
["Do not worship the perfect plan","Planning can become a polished form of avoidance. Start with what you know, learn from the result and improve while moving.","Progress needs participation.","peaksB"],
["Your standards shape your days","What you tolerate from your own habits becomes the architecture of your life. Raise the standard in one place today.","Make your daily choices match your ambition.","coast"],
["Fear is not a forecast","Feeling afraid does not mean failure is waiting. It means you are near something uncertain. Prepare well, then move anyway.","Do not mistake fear for prophecy.","lonepine"],
["You can rebuild your identity through action","You do not have to keep repeating the story you have told about yourself. Practise a new behaviour until it becomes evidence.","Become it one decision at a time.","dunes"],
["The work nobody sees is still work","Skill grows in repetition, not applause. Keep refining the craft when there is no audience and no immediate reward.","Let your private effort become undeniable.","celestial"],
["Stop asking your potential for permission","You cannot think your way into a life you refuse to attempt. Give the idea a real deadline and a first imperfect version.","Make something real today.","cosmos"],
["Your focus is a form of wealth","A distracted day can disappear without leaving anything meaningful behind. Decide what deserves your attention before the noise decides for you.","Spend your hours deliberately.","sakura"],
["You are allowed to be a beginner","Being inexperienced is not a character flaw. It is the starting point of every skill you have not mastered yet.","Be willing to look new before you become great.","surf"],
["Do not let one failure become your identity","A result can expose what needs work without defining what you are capable of. Study the lesson. Adjust the method. Continue.","Take the feedback, not the label.","skyline"],
["Ambition needs a system","A goal without a repeatable routine depends on motivation showing up on time. Build a process that carries you on ordinary days.","Make consistency easier than excuses.","waterfall"],
["Your life is not a rehearsal","The hours passing today are part of your actual life, not a warm-up for some distant perfect season. Stop postponing meaningful action.","Use the day you have.","peaksB"],
["You do not need to feel powerful to act","Confidence often arrives after evidence. Do the task while doubt is present and let your actions give your mind a reason to believe.","Move first. Let confidence follow.","lonepine"],
["Choose growth over being comfortable","The familiar can feel safe while quietly keeping you small. Challenge one assumption, attempt one harder thing and expand your range.","Let discomfort teach you.","dunes"],
["Your habits are shaping your options","The choices you repeat today become the abilities and opportunities available tomorrow. Build habits that widen your future.","Practise for the life you want.","coast"],
["Be serious about your own potential","You cannot control every outcome, but you can stop treating your ability like an optional extra. Give it time, structure and effort.","Take your own future seriously.","celestial"],
["A slow season is not a wasted season","Some progress is quiet: learning, recovering, saving, practising and preparing. Do not dismiss the foundations because they are not visible yet.","Build the roots. The rest can follow.","cosmos"],
["Stop confusing motion with progress","A packed schedule can still avoid the one task that matters. Identify the real priority and give it your clearest energy.","Do the meaningful thing first.","sakura"],
["You can outgrow your old limits","A belief about what you can do is not a permanent boundary. Test it with preparation, repetition and a willingness to learn.","Your current limits are not your final form.","surf"],
["Make your word mean something to you","Each small promise kept builds self-trust. Start with one commitment you can honour today, then let the evidence accumulate.","Trust is built by what you do.","skyline"],
["Become the proof","You do not need to announce every plan or explain every ambition. Let your finished work, stronger habits and changed decisions speak.","Less declaration. More demonstration.","waterfall"]
];
var evening=[
["The day is over. The lesson can stay.","You do not need to replay every mistake to prove you have learned from it. Keep the insight and stop punishing yourself with the scene.","Keep the lesson. Release the replay.","lonepine"],
["Your unfinished list is not your identity","There will always be another task. What remains undone tonight does not cancel what you attempted, learned or completed.","A list cannot measure your worth.","dunes"],
["Be honest about the day","Name what you avoided, what you handled well and what needs to change. Honest reflection is useful; endless self-criticism is not.","Review the day. Do not condemn yourself.","coast"],
["You cannot recover while racing your thoughts","The mind needs room to settle. Write down the next step if you must, then let the rest wait until morning.","Rest is part of the strategy.","waterfall"],
["One setback does not get the final word","A difficult result is information, not a life sentence. Tomorrow you can adjust the approach with what today taught you.","The result is not the whole story.","peaksB"],
["Stop carrying tomorrow into tonight","Prepare what you reasonably can, then stop trying to solve an unwritten day. You need rest more than another hour of worry.","Tomorrow can wait for tomorrow.","cosmos"],
["You are more than your output","Your value is not a dashboard, a bank balance, a title or a number of completed tasks. You are a human being, not a performance report.","You exist beyond what you produce.","sakura"],
["Do not turn regret into a residence","A mistake deserves reflection and, where possible, repair. It does not deserve every hour of your night.","Learn from it. Do not live inside it.","surf"],
["Quiet progress still counts","Maybe nobody saw the discipline it took to keep going, the skill you practised or the temptation you resisted. The work still happened.","Private effort is real effort.","skyline"],
["You are allowed to stop for today","Exhaustion is not proof of commitment. A clear stopping point protects the energy you will need to continue.","Stop before you empty yourself.","dunes"],
["Measure the day by more than its outcome","You cannot control every result. You can recognise the courage to attempt, the patience to learn and the discipline to return.","Respect the effort as well as the result.","lonepine"],
["Forgive the version of you that was learning","You made decisions with the awareness and tools you had at the time. Take responsibility for what needs changing without turning growth into self-punishment.","You can improve without hating who you were.","peaksB"],
["Not every problem deserves midnight","Some questions become louder when you are tired. Give them daylight, perspective and a rested mind before deciding what they mean.","Do not let fatigue write the conclusion.","waterfall"],
["Your pace is not proof of your worth","A slower day does not make you less capable. Some seasons require patience, recovery or a different method.","Slow is a pace, not an identity.","celestial"],
["Let the numbers be information, not identity","A metric can tell you what happened. It cannot tell you everything you are or everything you can become.","Read the data. Keep your dignity.","cosmos"],
["You can be disappointed without giving up","It did not go as planned. Admit that plainly, take the useful lesson and leave enough room for another attempt.","Disappointment is a feeling, not a destination.","sakura"],
["Rest is a decision to continue","You are not quitting by closing the laptop, putting down the phone or choosing sleep. You are protecting the mind that will return to the work.","Recover with intention.","surf"],
["Stop making a permanent verdict from a temporary mood","A tired mind can make the future look smaller than it is. Do not make major conclusions about your life from one difficult evening.","Let the feeling pass before the verdict.","skyline"],
["Notice what you did not give up on","The small task completed, the page written, the habit restarted — these are not trivial. They are evidence that change is happening.","Give the small victories their weight.","coast"],
["You do not have to solve your whole life tonight","Choose one useful adjustment for tomorrow. The rest can remain unanswered while you sleep.","One next step is enough for now.","lonepine"],
["Your past is evidence, not a prison","You can remember where you fell short without deciding that is all you will ever be. Let experience sharpen your next decision.","Use the past. Do not live there.","dunes"],
["You are allowed to change the strategy","Persistence does not mean repeating what is not working forever. Review the method, learn from the result and make a smarter attempt.","Stay committed to the goal, flexible with the method.","cosmos"],
["The quiet hours reveal your priorities","When the noise settles, notice what still matters to you. Let that clarity shape how you spend the next day.","Listen for what remains important.","peaksB"],
["Do not confuse exhaustion with failure","You may be tired because you have been carrying a demanding season. Rest, recover and assess the path with a clearer mind.","You need recovery, not a harsher verdict.","waterfall"],
["You have survived uncertainty before","You have faced days without knowing how they would end. Remember that uncertainty is uncomfortable, but it is not proof that you cannot handle what comes.","You can meet what comes one step at a time.","celestial"],
["Release the need to have everything figured out","Some answers require time, experiments and mistakes. You can be serious about your future without demanding certainty from tonight.","Let the unanswered stay open.","sakura"],
["A better tomorrow starts with an honest review","What worked? What wasted your energy? What deserves a different approach? Ask without shame, then make one clear adjustment.","Reflect to improve, not to punish.","surf"],
["You are not behind in your own life","There is no universal clock measuring your progress. Build at a pace that lets you develop something solid and sustainable.","Your path does not need a deadline from the world.","skyline"],
["Let today end without erasing your ambition","You can rest deeply and still want more from your life. Ambition does not require you to be at war with yourself.","Rest. Your purpose will still be there.","coast"],
["Tomorrow is another chance to act differently","You cannot edit today, but you can use what it taught you. Close the day with a clear mind and a decision to keep becoming.","Take the lesson into tomorrow, not the weight.","lonepine"]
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