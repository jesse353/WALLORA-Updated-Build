/* WALLORA IQ integrated feature. Reuses WALLORA's existing Firebase session. */
(function(){
'use strict';
const IQ={level:'advanced',attemptId:null,questions:[],answers:{},index:0,deadline:0,durationMs:0,timer:null,busy:false,run:0,preparing:false,scope:'global',readiness:{ready:false,loading:true,approvedPerLevel:{},dynamicGeneration:false}};
const levels=['advanced','expert','master','insane'];
const testMode=false;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const user=()=>((typeof FB!=='undefined'&&FB.user)||(typeof FB!=='undefined'&&FB.auth&&FB.auth.currentUser)||null);
const saved=()=>{try{return sessionStorage.getItem('wallora.iq.activeAttempt')||''}catch(e){return ''}};
const saveId=id=>{try{if(id)sessionStorage.setItem('wallora.iq.activeAttempt',id);else sessionStorage.removeItem('wallora.iq.activeAttempt')}catch(e){}};
const akey=()=>IQ.attemptId?'wallora.iq.answers.'+IQ.attemptId:'';
const saveAnswers=()=>{try{if(akey())sessionStorage.setItem(akey(),JSON.stringify(IQ.answers))}catch(e){}};
const restoreAnswers=()=>{try{IQ.answers=JSON.parse(sessionStorage.getItem(akey())||'{}')||{}}catch(e){IQ.answers={}}};
const clearAnswers=()=>{try{if(akey())sessionStorage.removeItem(akey())}catch(e){}};
function status(t,bad){for(const id of ['iqLaunchStatus','iqStatus']){const n=$(id);if(n){n.textContent=t||'';n.classList.toggle('bad',!!bad);n.setAttribute('role',bad?'alert':'status')}}}
function err(code){return ({reviewed_bank_not_ready:'Ranked play is paused until the question bank passes its editorial readiness checks.',question_generation_unavailable:'Fresh questions could not pass source and quality checks. No repeated questions were issued.',question_quality_threshold_not_met:'The source and answer checks could not verify 20 distinct questions. No timer started and no questions were repeated. Please try again shortly.',question_model_timeout_generation:'Question generation timed out before producing a complete set. No timer started and no challenge was reserved. Please try again shortly.',question_model_timeout_validation:'The independent answer check timed out. No unverified questions were issued and no timer started. Please try again shortly.',question_generation_incomplete:'The question generator returned too few candidates. Please retry.',question_sources_insufficient:'Not enough trusted source pages could be retrieved. Please retry shortly.',question_pool_low:'There are not enough fresh questions available yet. Please try again shortly.',question_sources_insufficient:'Trusted source material is temporarily unavailable. No unverified questions were issued.',ranked_persistence_unavailable:'Ranked play is paused until server-side profile persistence is verified.',attempt_in_progress:'You already have a challenge in progress. Resume it instead of starting another.',question_bank_unavailable:'The approved question bank is temporarily unavailable.',not_enough_unseen_questions:'There are not enough unseen approved questions for this round.',attempt_expired:'The server countdown has expired.',attempt_already_submitted:'This challenge has already been submitted.'})[code]||code||'The ranked service is temporarily unavailable.'}
async function api(path,method,body){
 const u=user();if(!u)throw Error('Sign in to WALLORA first. IQ uses your existing WALLORA account.');
 const send=async(force)=>{const token=await u.getIdToken(!!force);return fetch((testMode?'/api/__test/iq':'/api/iq')+path,{method:method||'GET',headers:Object.assign({Authorization:'Bearer '+token},body?{'Content-Type':'application/json'}:{}),body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(180000)})};
 let r;try{r=await send(false)}catch(e){if(e&&e.name==='TimeoutError')throw Error('Question preparation is taking longer than expected. No countdown has started. Please wait briefly, then try again; the server will safely release an unfinished reservation.');throw Error('Could not reach the ranked service. Your saved answers have been kept; retry when connected.')}
 if(r.status===401||r.status===403)r=await send(true);
 let d={};try{d=await r.json()}catch(e){}if(!r.ok){const failure=Error(d.message||err(d.error));failure.code=d.error||'';failure.status=r.status;throw failure}return d;
}
async function refreshReadiness(){
 const u=user();
 if(!u){IQ.readiness={ready:false,loading:false,approvedPerLevel:{},dynamicGeneration:false};renderLaunchState();return}
 IQ.readiness={...IQ.readiness,loading:true};
 try{
  const token=await u.getIdToken();
  const path=testMode?'/api/__test/iq/health':'/api/iq/health';
  const response=await fetch(path,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||'readiness_unavailable');
  IQ.readiness={ready:data.ready===true,loading:false,approvedPerLevel:data.approvedPerLevel||{},blockers:data.blockers||[],requiredPerLevel:Number(data.requiredPerLevel||200),dynamicGeneration:data.dynamicGeneration===true};
 }catch(e){IQ.readiness={ready:false,loading:false,approvedPerLevel:{},dynamicGeneration:false,blockers:['readiness_unavailable'],error:e.message||'readiness_unavailable'};}
 renderLaunchState();
}
function renderLaunchState(){
 if(IQ.preparing)return;
 const button=$('iqStartButton'),note=$('iqReviewText');
 if(button){
  const canResume=!!IQ.attemptId,ready=IQ.readiness.ready;
  button.disabled=!(ready||canResume);
  button.setAttribute('aria-disabled',String(button.disabled));
  const label=canResume?(testMode?'RESUME TEST CHALLENGE':'RESUME CHALLENGE'):testMode?'START SYNTHETIC CHALLENGE':'START RANKED CHALLENGE';
  button.innerHTML=(IQ.readiness.loading&&!canResume?'CHECKING READINESS':!ready&&!canResume?(testMode?'SYNTHETIC TEST UNAVAILABLE':'RANKED PLAY IN REVIEW'):label)+' <span>↗</span>';
 }
 if(note){
  if(testMode)note.textContent='Synthetic test rounds use isolated sample questions and never affect real rankings.';
  else if(IQ.readiness.ready)note.textContent=IQ.readiness.dynamicGeneration?'Dynamic engine ready. Questions are source-grounded and independently checked, with per-player no-repeat rotation. Automated checks are not human editorial approval.':'Ranked play is ready. Questions, timing and scoring are verified by the WALLORA server.';
  else if(IQ.readiness.blockers?.includes('reviewed_question_bank_incomplete')){
   const counts=IQ.readiness.approvedPerLevel||{};
   note.textContent='Ranked play is paused: '+['advanced','expert','master','insane'].map(k=>k[0].toUpperCase()+k.slice(1)+' '+Number(counts[k]||0)+'/'+IQ.readiness.requiredPerLevel).join(' · ')+'. The question bank must pass editorial review before ranked play opens.';
  }else note.textContent='Ranked readiness could not be verified. Play remains safely locked until the service is available.';
 }
}
function livingEntry(){return '<section class="iq-living-entry"><div class="iq-entry-art" aria-hidden="true"></div><div class="iq-entry-copy"><small>WALLORA / INTELLIGENCE</small><h2>WALLORA <em>IQ</em></h2><p>Clarity is a competitive edge. Twenty questions. One continuous clock. A rank that is earned.</p><button type="button" data-iq="open">ENTER THE IQ EXPERIENCE <span>↗</span></button></div><div class="iq-entry-mark">IQ</div></section>'}
function open(){
 if(!user()){toast('Sign in to WALLORA first to access IQ.');if(typeof showGate==='function')showGate('welcome');return}
 cancelPreparation();IQ.attemptId=saved();IQ.questions=[];IQ.answers={};IQ.index=0;IQ.busy=false;
 sheet('<div class="iq-panel iq-original-page iq-reference-page"><header class="iq-reference-head"><button class="iq-back" data-iq="close" aria-label="Back">‹</button><div class="iq-reference-brand">W A L L O R A <em>I Q</em></div><button class="iq-trophy" data-iq="leaderboard" aria-label="Leaderboard">♜</button></header><section class="iq-reference-hero"><h1>See deeper.<br><em>Think sharper.</em></h1></section><div id="iqView"></div><footer class="iq-page-footer">WALLORA IQ — SERVER VERIFIED</footer></div>');
 $('layer').classList.add('iq-layer');home();
}
function home(){
 const v=$('iqView');if(!v)return;
 const duration={advanced:80,expert:120,master:160,insane:200};
 const roman={advanced:'I',expert:'II',master:'III',insane:'IV'};
 const selected=IQ.level;
 const seconds=duration[selected],mins=String(Math.floor(seconds/60)).padStart(2,'0'),secs=String(seconds%60).padStart(2,'0');
 v.innerHTML=
 '<section class="iq-clock-wrap"><div class="iq-clock"><div class="iq-clock-track"></div><div class="iq-clock-ticks"></div><div class="iq-clock-center"><small>'+selected.toUpperCase()+'</small><strong>'+seconds+'</strong><span>SECONDS</span></div></div><div class="iq-clock-caption">20 QUESTIONS <i>·</i> ONE CLOCK</div></section>'+
 '<section class="iq-reference-levels" aria-label="Choose difficulty">'+levels.map(l=>'<button class="iq-reference-level '+(selected===l?'active':'')+'" data-iq="level" data-level="'+l+'" aria-pressed="'+(selected===l?'true':'false')+'"><i>'+roman[l]+'</i><b>'+l.toUpperCase()+'</b><strong>'+duration[l]+'s</strong></button>').join('')+'</section>'+
 '<section class="iq-reference-record"><div class="iq-standing"><small>YOUR STANDING</small><strong id="iqRank">Observer</strong></div><div class="iq-record-stat"><b id="iqXp">0</b><small>XP</small></div><div class="iq-record-stat"><b id="iqBest">0/20</b><small>BEST</small></div><div class="iq-record-stat"><b id="iqAccuracy">—</b><small>ACCURACY</small></div></section>'+
 '<section class="iq-reference-board"><nav class="iq-board-tabs">'+['global','weekly','friends'].map(s=>'<button data-iq="scope" data-scope="'+s+'" class="'+(IQ.scope===s?'active':'')+'">'+s.toUpperCase()+'</button>').join('')+'</nav><div id="iqBoard"><p class="iq-board-empty">#1 is still open. <span>No verified scores yet.</span></p></div></section>'+
 '<section class="iq-reference-launch"><button type="button" id="iqStartButton" class="iq-primary iq-launch-button" data-iq="start" disabled aria-disabled="true">CHECKING READINESS</button><p id="iqLaunchStatus" class="iq-status" role="status" aria-live="polite"></p><p id="iqReviewText" class="iq-reference-footnote">Checking ranked challenge readiness…</p></section>';
 refreshProfile();refreshReadiness();
}
async function refreshProfile(){const n=$('iqProfile');try{const p=await api('/profile','GET');const rank=$('iqRank'),xp=$('iqXp'),best=$('iqBest'),accuracy=$('iqAccuracy');if(rank)rank.textContent=p.rank||'Observer';if(xp)xp.textContent=Number(p.lifetimeXp||0).toLocaleString();if(best)best.textContent=Number(p.best||0)+'/20';if(accuracy)accuracy.textContent=p.accuracy==null?'—':p.accuracy+'%';if(n)n.textContent='';}catch(e){const rank=$('iqRank');if(rank)rank.textContent='Observer';}}
function quiz(){
 const q=IQ.questions[IQ.index],v=$('iqView');if(!q||!v)return;
 v.innerHTML='<section class="iq-game-clock-wrap"><div class="iq-game-clock" id="iqGameClock" role="timer" aria-label="Time remaining"><div class="iq-game-clock-segments"></div><div class="iq-game-clock-ticks"></div><div class="iq-game-clock-center"><small>'+esc(IQ.level.toUpperCase())+'</small><strong id="iqTimer">--:--</strong><span>REMAINING</span></div></div><div class="iq-game-clock-caption">20 QUESTIONS <i>·</i> ONE CLOCK</div></section><div class="iq-quiz-top"><small>WALLORA IQ / RANKED</small><b>QUESTION '+String(IQ.index+1).padStart(2,'0')+' / 20</b></div><div class="iq-progress" role="progressbar" aria-valuemin="0" aria-valuemax="20" aria-valuenow="'+(IQ.index+1)+'" aria-label="Challenge progress"><i style="width:'+((IQ.index+1)/20*100)+'%"></i></div><div class="iq-meta">'+esc(q.topic||'WALLORA IQ')+'</div><h3 class="iq-question iq-question-enter" aria-live="polite">'+esc(q.prompt)+'</h3><div class="iq-options" role="group" aria-label="Answer choices">'+q.options.map((o,i)=>'<button type="button" class="iq-option '+(IQ.answers[q.id]===o.id?'selected':'')+'" data-iq="answer" data-id="'+esc(o.id)+'" aria-pressed="'+(IQ.answers[q.id]===o.id?'true':'false')+'"><b>'+String.fromCharCode(65+i)+'</b><span>'+esc(o.text)+'</span></button>').join('')+'</div><div class="iq-next"><small>ONE COUNTDOWN · NO RESET</small><button type="button" class="iq-primary" data-iq="next">'+(IQ.index===IQ.questions.length-1?'SUBMIT ANSWERS':'NEXT QUESTION')+' ↗</button></div><p id="iqStatus" class="iq-status" role="status" aria-live="polite"></p>';
 tick();
}
function tick(){
 const n=$('iqTimer'),ring=$('iqGameClock');if(!n)return;
 const s=Math.max(0,Math.ceil((IQ.deadline-Date.now())/1000));
 n.textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
 const ratio=IQ.durationMs>0?Math.max(0,Math.min(1,(IQ.deadline-Date.now())/IQ.durationMs)):1;
 if(ring){ring.style.setProperty('--iq-angle',(ratio*360)+'deg');ring.style.setProperty('--iq-remaining',String(ratio));ring.classList.toggle('is-urgent',s<=20&&s>0);ring.classList.toggle('is-expired',s<=0)}
 n.classList.toggle('is-urgent',s<=20&&s>0);n.classList.toggle('is-expired',s<=0);
 if(s<=0&&IQ.timer){clearInterval(IQ.timer);IQ.timer=null;submit(true)}
}
function clock(deadline){IQ.deadline=Number(deadline);if(IQ.timer)clearInterval(IQ.timer);IQ.timer=setInterval(tick,200);tick()}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function cancelButton(show){
 let b=$('iqCancelButton');
 if(!show){if(b)b.remove();return}
 if(b)return;const at=$('iqLaunchStatus');if(!at)return;
 b=document.createElement('button');b.type='button';b.id='iqCancelButton';b.className='iq-primary';b.dataset.iq='cancel';b.textContent='CANCEL';at.after(b);
}
// Stops waiting at once. Nothing is reserved while preparing; a late challenge is released below.
function cancelPreparation(){
 if(!IQ.preparing)return;IQ.run++;IQ.preparing=false;IQ.busy=false;cancelButton(false);renderLaunchState();
 status('Preparation cancelled. No timer started. Verified questions are kept for next time.');
}
// Asks in short steps until 20 verified questions are ready. Returns null if cancelled.
async function prepare(run,level){
 const startedAt=Date.now();let stalled=0,ready=0,steps=0,following=false;
 while(run===IQ.run){
  let c;
  try{c=await api('/challenge','POST',{level:level,continue:following})}
  catch(e){
   if(run!==IQ.run)return null;
   if(e.code!=='preparation_in_progress'||Date.now()-startedAt>360000)throw e;
   following=true;await pause(4000);continue;
  }
  if(run!==IQ.run){if(c.attemptId)api('/cancel','POST',{}).catch(()=>{});return null}
  if(c.status!=='preparing')return c;
  following=true;steps++;
  stalled=Number(c.added)>0?0:stalled+1;ready=Number(c.ready)||0;
  if(stalled>=3||steps>=10||Date.now()-startedAt>360000)throw Error('Only '+ready+' of 20 questions passed verification this time. They are saved, so trying again continues from there. No timer started.');
  status(ready+' of 20 questions verified. Checking more sources and answers…');
 }
 return null;
}
async function start(){
 const button=$('iqStartButton');
 if(IQ.busy)return;
 if(!IQ.attemptId&&!IQ.readiness.ready){status('The ranked service has not confirmed readiness yet. Please wait for the readiness check.',true);return}
 IQ.busy=true;const run=++IQ.run,level=IQ.level;
 if(button){button.disabled=true;button.textContent=IQ.attemptId?'RESUMING CHALLENGE…':'PREPARING YOUR CHALLENGE…'}
 status('Preparing 20 fresh questions and reserving your challenge… This can take a few minutes when new questions need to be verified.');
 try{
  if(IQ.attemptId){await resume();return}
  IQ.preparing=true;cancelButton(true);
  const c=await prepare(run,level);
  if(!c)return;
  IQ.preparing=false;cancelButton(false);
  if(!c.attemptId||!Array.isArray(c.questions)||c.questions.length!==20)throw Error('The server did not return a complete 20-question challenge. No timer has started. Please retry.');
  if(c.questions.some(q=>!q||typeof q.id!=='string'||typeof q.prompt!=='string'||!Array.isArray(q.options)||q.options.length!==4))throw Error('The server returned an incomplete question set. No timer has started. Please retry.');
  IQ.level=level;IQ.attemptId=c.attemptId;saveId(IQ.attemptId);IQ.questions=c.questions;IQ.answers={};IQ.index=0;saveAnswers();
  const s=await api('/start','POST',{attemptId:IQ.attemptId,timezoneOffsetMinutes:new Date().getTimezoneOffset()});
  if(!Number.isFinite(Number(s.deadlineAt)))throw Error('The server did not return a valid countdown deadline. Your challenge is saved; use Resume Challenge.');
  IQ.durationMs=Number(s.durationSeconds||({advanced:80,expert:120,master:160,insane:200}[IQ.level]))*1000;quiz();clock(s.deadlineAt);
 }catch(e){if(run!==IQ.run)return;if(e.code==='attempt_in_progress'||e.message==='Finish or let your current challenge expire before starting another.'){IQ.attemptId=null;saveId('');await resume()}else status(e.message||'The challenge could not be started. Please retry.',true)}
 finally{if(run===IQ.run){IQ.busy=false;IQ.preparing=false;cancelButton(false);renderLaunchState()}}
}
async function resume(){
 try{const id=IQ.attemptId||saved(),r=await api('/resume'+(id?'?attemptId='+encodeURIComponent(id):''),'GET');
 if(r.completed&&r.result){clearAnswers();saveId('');IQ.attemptId=null;result(r.result,true);return}
 if(!r.active){IQ.attemptId=null;saveId('');home();status(r.expired?'Your previous challenge expired. Start a new one.':'No active challenge found.');return}
 if(!Array.isArray(r.questions)||r.questions.length!==20||r.questions.some(q=>!q||typeof q.id!=='string'||typeof q.prompt!=='string'||!Array.isArray(q.options)||q.options.length!==4))throw Error('Your saved challenge could not be restored as 20 complete questions. The server has kept the attempt; please retry recovery.');
 IQ.attemptId=r.attemptId;saveId(IQ.attemptId);IQ.level=r.level;IQ.questions=r.questions;restoreAnswers();const firstUnanswered=IQ.questions.findIndex(q=>!IQ.answers[q.id]);IQ.index=firstUnanswered>=0?firstUnanswered:Math.max(0,IQ.questions.length-1);
 if(r.status==='ready'){const s=await api('/start','POST',{attemptId:IQ.attemptId,timezoneOffsetMinutes:new Date().getTimezoneOffset()});IQ.durationMs=Number(s.durationSeconds||({advanced:80,expert:120,master:160,insane:200}[IQ.level]))*1000;clock(s.deadlineAt)}else{IQ.durationMs=({advanced:80,expert:120,master:160,insane:200}[IQ.level])*1000;clock(r.deadlineAt)}quiz();
 }catch(e){status(e.message,true)}
}
async function submit(auto){
 if(IQ.busy||!IQ.attemptId)return;IQ.busy=true;status(auto?'Time is up. Submitting recorded answers…':'Submitting to the ranked server…');
 try{const answers=IQ.questions.filter(q=>IQ.answers[q.id]).map(q=>({questionId:q.id,optionId:IQ.answers[q.id]}));
 const r=await api('/submit','POST',{attemptId:IQ.attemptId,answers});if(IQ.timer)clearInterval(IQ.timer);IQ.timer=null;clearAnswers();saveId('');IQ.attemptId=null;result(r,false);
 }catch(e){status(e.message+' Your selections are retained. Retry submission without restarting the timer.',true)}finally{IQ.busy=false}
}
function result(x,recovered){
 const v=$('iqView');if(!v)return;
 IQ.lastResult={score:Number(x.score||0),total:Number(x.total||20),accuracy:Number(x.accuracy||0),xp:Number(x.xpAwarded||0),elapsed:Number(x.elapsedMs||0),level:String(x.level||IQ.level||'advanced'),rank:String(x.rank||'RANK PENDING'),name:profileName()};
 const eligible=x.newYearGiftEligible===true;
 v.innerHTML='<div class="iq-result"><small>CHALLENGE COMPLETE</small><div class="iq-score">'+esc(x.score)+'<span> / '+esc(x.total)+'</span></div><h3>'+esc(x.rank||'RANK PENDING')+'</h3><div class="iq-stats"><div><b>'+esc(x.accuracy)+'%</b><small>ACCURACY</small></div><div><b>+'+esc(x.xpAwarded)+'</b><small>XP EARNED</small></div><div><b>'+Math.round(Number(x.elapsedMs||0)/1000)+'s</b><small>TIME USED</small></div></div><p>'+(recovered?'Your verified result was recovered.':'Your result was calculated by the ranked server.')+'</p>'+(eligible?'<p class="iq-gift-qualified">You meet the New Year gift score requirements. Final placement depends on the verified qualifying leaderboard.</p>':'')+(Array.isArray(x.explanations)&&x.explanations.some(item=>!item.correct)?'<section class="iq-answer-review"><div class="iq-answer-review-head"><small>LEARN FROM THE ROUND</small><h4>Answers to review</h4><p>Here are the questions you missed and the correct answers.</p></div>'+x.explanations.filter(item=>!item.correct).map((item,i)=>'<article class="iq-review-item"><small>QUESTION '+String(i+1).padStart(2,'0')+'</small><h5>'+esc(item.prompt||'Question')+'</h5><p class="iq-your-answer"><b>Your answer:</b> '+esc(item.selectedAnswer||'Not answered')+'</p><p class="iq-correct-answer"><b>Correct answer:</b> '+esc(item.correctAnswer||'See explanation below')+'</p>'+(item.explanation?'<p class="iq-review-explanation">'+esc(item.explanation)+'</p>':'')+(item.source?.url?'<a href="'+esc(item.source.url)+'" target="_blank" rel="noopener noreferrer">SOURCE ↗</a>':'')+'</article>').join('')+'</section>':'')+'<div class="iq-share-actions"><button class="iq-share-button" data-iq="share-score">SHARE SCORE AS IMAGE ↗</button></div>'+(eligible?'<button class="iq-gift-wallet-open" data-iq="gift-wallet">SUBMIT SOLANA WALLET ↗</button>':'')+'<button class="iq-primary iq-back-to-iq" data-iq="home">BACK TO IQ ↗</button></div>';
}
async function openGiftWalletModal(){
 let state={submitted:false};try{state=await api('/gift-wallet','GET')}catch(e){}
 if(state.submitted){showGiftWalletModal(true);return}
 showGiftWalletModal(false);
}
function showGiftWalletModal(submitted){
 let el=document.getElementById('iqGiftWalletModal');if(el)el.remove();
 el=document.createElement('div');el.id='iqGiftWalletModal';el.className='iq-gift-modal-backdrop';el.setAttribute('role','presentation');
 el.innerHTML='<section class="iq-gift-modal" role="dialog" aria-modal="true" aria-labelledby="iqGiftWalletTitle"><button class="iq-gift-modal-close" type="button" data-iq="gift-wallet-close" aria-label="Close">×</button><div class="iq-gift-modal-mark">✦</div><small class="iq-gift-modal-kicker">WALLORA / NEW YEAR SURPRISE</small><h2 id="iqGiftWalletTitle">'+(submitted?'Wallet received.':'You’ve earned your place.')+'</h2><p>'+(submitted?'Your Solana wallet address has already been securely submitted for this account.':'Your verified challenge meets the qualification score. Add your Solana wallet address so we can contact the confirmed winners.')+'</p>'+(submitted?'<div class="iq-gift-modal-success">WALLET RECEIVED · AWAITING FINAL VERIFICATION</div>':'<label for="iqGiftWalletAddress">SOLANA WALLET ADDRESS</label><input id="iqGiftWalletAddress" type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="44" placeholder="Paste your Solana public address"><small class="iq-gift-modal-hint">Public address only. Never enter your seed phrase or private key.</small><p id="iqGiftWalletError" class="iq-gift-modal-error" role="alert"></p><button type="button" class="iq-gift-modal-submit" data-iq="gift-wallet-submit">SUBMIT WALLET ADDRESS ↗</button>')+'<button type="button" class="iq-gift-modal-later" data-iq="gift-wallet-close">'+(submitted?'CLOSE':'I’LL DO THIS LATER')+'</button><small class="iq-gift-modal-foot">Submission does not guarantee a prize. Final winner verification applies.</small></section>';
 document.body.appendChild(el);
 const input=el.querySelector('#iqGiftWalletAddress');if(input)input.focus();
}
async function submitGiftWalletFromModal(){
 const el=document.getElementById('iqGiftWalletModal'),input=el?.querySelector('#iqGiftWalletAddress'),button=el?.querySelector('[data-iq="gift-wallet-submit"]'),error=el?.querySelector('#iqGiftWalletError');
 const address=String(input?.value||'').trim();
 if(!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)){if(error)error.textContent='That address doesn’t look like a valid Solana public address.';input?.focus();return}
 if(button){button.disabled=true;button.textContent='SECURELY SUBMITTING…'}
 if(error)error.textContent='';
 try{await api('/gift-wallet','POST',{address});showGiftWalletModal(true)}
 catch(e){if(error)error.textContent=e.message||'We couldn’t save your wallet. Please try again.';if(button){button.disabled=false;button.textContent='SUBMIT WALLET ADDRESS ↗'}}
}

function profileName(){const p=window.WALLORA_PROFILE||window.currentUserProfile||{};const u=user()||{};return String(p.displayName||p.name||u.displayName||u.email?.split('@')[0]||'WALLORA Seeker').trim().slice(0,48)}
function profileAvatarUrl(){const p=window.WALLORA_PROFILE||window.currentUserProfile||{};const u=user()||{};return String(p.avatarUrl||p.photoURL||p.photoUrl||u.photoURL||'').trim()}
function loadShareAvatar(url){return new Promise(resolve=>{if(!url){resolve(null);return}const im=new Image();im.crossOrigin='anonymous';im.onload=()=>resolve(im);im.onerror=()=>resolve(null);im.src=url})}
async function shareImageCard(kind,data){
 const c=document.createElement('canvas');c.width=1080;c.height=1350;const g=c.getContext('2d');
 const bg=g.createLinearGradient(0,0,1080,1350);bg.addColorStop(0,'#21140c');bg.addColorStop(.48,'#0c0907');bg.addColorStop(1,'#030303');g.fillStyle=bg;g.fillRect(0,0,1080,1350);
 const glow=g.createRadialGradient(850,150,20,850,150,650);glow.addColorStop(0,'rgba(242,162,77,.28)');glow.addColorStop(1,'rgba(242,162,77,0)');g.fillStyle=glow;g.fillRect(0,0,1080,900);
 g.strokeStyle='rgba(242,162,77,.42)';g.lineWidth=2;g.strokeRect(54,54,972,1242);
 g.fillStyle='#f2a24d';g.font='700 32px Arial';g.fillText('W A L L O R A',94,145);
 g.fillStyle='#f6eadc';g.font='600 76px Georgia';g.fillText('IQ',94,245);
 g.fillStyle='#b9a691';g.font='24px Arial';g.fillText(kind==='score'?'VERIFIED CHALLENGE RESULT':'LEADERBOARD STANDING',96,305);
 // Player identity: use the signed-in WALLORA profile photo and display name.
 const name=profileName(),avatar=await loadShareAvatar(profileAvatarUrl());
 const ax=154,ay=432,ar=58;
 g.save();g.beginPath();g.arc(ax,ay,ar+5,0,Math.PI*2);g.fillStyle='rgba(242,162,77,.16)';g.fill();
 g.beginPath();g.arc(ax,ay,ar,0,Math.PI*2);g.clip();
 if(avatar){const side=Math.min(avatar.naturalWidth||avatar.width,avatar.naturalHeight||avatar.height),sx=((avatar.naturalWidth||avatar.width)-side)/2,sy=((avatar.naturalHeight||avatar.height)-side)/2;g.drawImage(avatar,sx,sy,side,side,ax-ar,ay-ar,ar*2,ar*2)}
 else{g.fillStyle='#342116';g.fillRect(ax-ar,ay-ar,ar*2,ar*2);g.fillStyle='#f2a24d';g.font='bold 48px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText((name.trim()[0]||'W').toUpperCase(),ax,ay)}
 g.restore();g.beginPath();g.arc(ax,ay,ar+2,0,Math.PI*2);g.strokeStyle='rgba(242,162,77,.9)';g.lineWidth=4;g.stroke();
 g.textAlign='left';g.textBaseline='alphabetic';g.fillStyle='#f6eadc';g.font='bold 42px Arial';g.fillText(name,242,425,700);
 
 g.strokeStyle='rgba(242,162,77,.3)';g.beginPath();g.moveTo(96,535);g.lineTo(984,535);g.stroke();
 if(kind==='score'){
  g.fillStyle='#f2a24d';g.font='bold 190px Georgia';g.fillText(String(data.score),92,735);
  g.fillStyle='#9d8a76';g.font='54px Georgia';g.fillText('/ '+data.total,350,730);
  g.fillStyle='#f6eadc';g.font='bold 34px Arial';g.fillText(String(data.level).toUpperCase()+' LEVEL',98,825);
  [['ACCURACY',data.accuracy+'%'],['XP EARNED','+'+data.xp],['TIME USED',Math.round(data.elapsed/1000)+'s']].forEach((s,i)=>{const x=96+i*300;g.fillStyle='#9d8a76';g.font='22px Arial';g.fillText(s[0],x,965);g.fillStyle='#f2a24d';g.font='bold 48px Arial';g.fillText(s[1],x,1035)});
 }else{
  g.fillStyle='#9d8a76';g.font='26px Arial';g.fillText(data.scope.toUpperCase()+' RANK',98,655);
  g.fillStyle='#f2a24d';g.font='bold 180px Georgia';g.fillText('#'+data.rank,92,850);
  g.fillStyle='#9d8a76';g.font='24px Arial';g.fillText('VERIFIED WALLORA IQ POINTS',98,970);
  g.fillStyle='#f2a24d';g.font='bold 60px Arial';g.fillText(Number(data.points||0).toLocaleString()+' XP',98,1050);
 }
 g.fillStyle='#b9a691';g.font='26px Arial';g.fillText('SEE DEEPER. THINK SHARPER.',96,1170);
 g.fillStyle='#f2a24d';g.font='22px Arial';g.fillText('wallorawall.com',96,1220);
 g.fillStyle='#806b57';g.font='18px Arial';g.fillText('WALLORA IQ',96,1260);
 const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(!blob)throw Error('Could not create your share image. Please try again.');
 const file=new File([blob],kind==='score'?'wallora-iq-score.png':'wallora-iq-leaderboard.png',{type:'image/png'});
 if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))){try{await navigator.share({files:[file],title:'WALLORA IQ',text:kind==='score'?'My WALLORA IQ challenge result':'My WALLORA IQ leaderboard standing'});return}catch(e){if(e&&e.name==='AbortError')return}}
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);if(typeof toast==='function')toast('Your WALLORA IQ image is ready to share.');
}
function newYearGiftEntry(){
 return '<section class="iq-newyear-card"><div class="iq-gift-glow"></div><div class="iq-gift-art" aria-hidden="true"><span class="iq-gift-lid"></span><span class="iq-gift-box"></span><span class="iq-gift-ribbon"></span></div><div class="iq-gift-copy"><small>WALLORA / A NEW YEAR SURPRISE</small><h2>A gift is waiting.<br><em>Earn your place.</em></h2><p>A limited New Year challenge for the sharpest minds in WALLORA.</p><div class="iq-newyear-count" id="iqNewYearCount" aria-label="Countdown to 2027"><div class="iq-count-unit"><b data-count="days">--</b><span>DAYS</span></div><div class="iq-count-unit"><b data-count="hours">--</b><span>HOURS</span></div><div class="iq-count-unit"><b data-count="minutes">--</b><span>MINUTES</span></div><div class="iq-count-unit"><b data-count="seconds">--</b><span>SECONDS</span></div></div><div class="iq-gift-rule"><b>HOW TO QUALIFY</b><span>Complete one INSANE challenge: 20 questions, at least 18 correct, within the 200-second clock.</span><span>Use your verified WALLORA account. One qualifying attempt per account.</span><span>The three highest verified qualifying scores earn the gift. Ties are decided by the fastest completion time.</span></div><div class="iq-gift-standings" id="iqGiftStandings"><small>QUALIFYING STANDINGS</small><p>Sign in to view verified standings.</p></div><button type="button" class="iq-gift-cta" data-iq="gift-challenge">TAKE THE INSANE CHALLENGE ↗</button><small class="iq-gift-note">The surprise itself stays sealed until the New Year.</small></div></section>';
}
let giftClock=null;
function updateNewYearCountdown(){
 const n=$('iqNewYearCount'),home=$('iqHomeNewYearCount'),target=new Date(2027,0,1,0,0,0,0).getTime(),left=Math.max(0,target-Date.now());
 if(left===0){if(n)n.innerHTML='<div class="iq-count-arrived"><b>THE NEW YEAR IS HERE</b><span>THE SURPRISE AWAITS</span></div>';if(home)home.textContent='IT’S HERE';if(giftClock){clearInterval(giftClock);giftClock=null}return}
 const d=Math.floor(left/86400000),h=Math.floor(left%86400000/3600000),m=Math.floor(left%3600000/60000),s=Math.floor(left%60000/1000),hh=String(h).padStart(2,'0'),mm=String(m).padStart(2,'0'),ss=String(s).padStart(2,'0');
 if(home)home.textContent=d+'d '+hh+':'+mm+':'+ss;
 if(n){const set=(key,value)=>{const el=n.querySelector('[data-count="'+key+'"]');if(el)el.textContent=value};set('days',String(d));set('hours',hh);set('minutes',mm);set('seconds',ss)}
}
async function loadGiftStandings(){
 const el=$('iqGiftStandings');if(!el)return;
 if(!user()){el.innerHTML='<small>QUALIFYING STANDINGS</small><p>Sign in to view verified standings.</p>';return}
 try{
  const d=await api('/gift-leaderboard','GET'),rows=d.entries||[];
  el.innerHTML='<small>TOP QUALIFYING SCORES</small>'+(rows.length?rows.map(row=>'<div class="iq-gift-standing"><b>#'+esc(row.rank)+'</b><span>'+esc(row.displayName||'WALLORA member')+'</span><strong>'+esc(row.score)+'/20 · '+Math.round(Number(row.elapsedMs||0)/1000)+'s</strong></div>').join(''):'<p>No verified qualifying scores yet. The first place is open.</p>')+(d.ownEntry?'<p class="iq-gift-own">Your verified qualifying position: #'+esc(d.ownEntry.rank)+'</p>':'');
 }catch(e){el.innerHTML='<small>QUALIFYING STANDINGS</small><p>Verified standings are temporarily unavailable.</p>'}
}
async function leaderboard(scope){
 IQ.scope=scope||'global';const b=$('iqBoard');if(!b)return;if(testMode){b.innerHTML='<p class="iq-status">Leaderboards are disabled in synthetic test mode. Test scores stay isolated from real WALLORA rankings.</p>';return}b.innerHTML='<p class="iq-status">Loading leaderboard…</p>';
 try{const d=await api('/leaderboard?scope='+encodeURIComponent(IQ.scope),'GET'),rows=d.entries||[];IQ.lastStanding=d.ownStanding||null;
 b.innerHTML='<div class="iq-board-head"><b>LEADERBOARD</b>'+['global','weekly','friends'].map(s=>'<button data-iq="scope" data-scope="'+s+'" class="'+(IQ.scope===s?'active':'')+'">'+s.toUpperCase()+'</button>').join('')+'</div>'+(rows.length?rows.map(x=>'<div class="iq-row"><b>#'+esc(x.rank)+'</b><span>'+esc(x.displayName||'WALLORA member')+'</span><strong>'+Number(x.points||0).toLocaleString()+' XP</strong></div>').join(''):'<p class="iq-status">No verified scores yet. Complete a ranked challenge to appear here.</p>')+(IQ.lastStanding?'<button class="iq-share-button iq-board-share" data-iq="share-standing">SHARE MY '+IQ.scope.toUpperCase()+' POSITION AS IMAGE ↗</button>':'');
 }catch(e){b.innerHTML='<p class="iq-status bad">'+esc(e.message)+'</p>'}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-iq]');if(!b)return;const a=b.dataset.iq;
 if(a==='open'){e.preventDefault();open()}else if(a==='close'){cancelPreparation();if(IQ.timer)clearInterval(IQ.timer);IQ.timer=null;const layer=$('layer');if(layer)layer.classList.remove('iq-layer');closeL()}
 else if(a==='level'){cancelPreparation();IQ.level=b.dataset.level;home()}
 else if(a==='cancel'){cancelPreparation()}
 else if(a==='start'){start()}
 else if(a==='answer'){const q=IQ.questions[IQ.index];if(q){IQ.answers[q.id]=b.dataset.id;saveAnswers();quiz()}}
 else if(a==='next'){const current=IQ.questions[IQ.index];if(!current||!IQ.answers[current.id]){status('Choose an answer before continuing.',true);const first=$('iqView')?.querySelector('.iq-option');if(first)first.focus();return}if(IQ.index<IQ.questions.length-1){IQ.index++;quiz()}else submit(false)}
 else if(a==='home'){home()}
 else if(a==='leaderboard'){leaderboard('global')}
 else if(a==='scope'){leaderboard(b.dataset.scope)}
 else if(a==='share-score'){if(IQ.lastResult)shareImageCard('score',IQ.lastResult).catch(e=>status(e.message,true))}
 else if(a==='share-standing'){if(IQ.lastStanding)shareImageCard('standing',{...IQ.lastStanding,scope:IQ.scope,name:IQ.lastStanding.displayName||profileName()}).catch(e=>status(e.message,true))}
 else if(a==='gift-wallet'){openGiftWalletModal()}
 else if(a==='gift-wallet-submit'){submitGiftWalletFromModal()}
 else if(a==='gift-wallet-close'){const modal=document.getElementById('iqGiftWalletModal');if(modal)modal.remove()}
 else if(a==='gift-challenge'){const gift=document.getElementById('iqNewYearGiftOverlay');if(gift)gift.remove();open();IQ.level='insane';home();}
});
function openNewYearGift(){
 const prior=document.getElementById('iqNewYearGiftOverlay');if(prior)prior.remove();
 const overlay=document.createElement('div');overlay.id='iqNewYearGiftOverlay';overlay.className='iq-newyear-overlay';overlay.innerHTML='<div class="iq-newyear-dialog" role="dialog" aria-modal="true" aria-label="WALLORA New Year gift"><button type="button" class="iq-newyear-close" aria-label="Close New Year gift" data-newyear-close>×</button>'+newYearGiftEntry()+'</div>';
 document.body.appendChild(overlay);
 overlay.addEventListener('click',e=>{if(e.target===overlay||e.target.closest('[data-newyear-close]'))overlay.remove()});
 const closeOnEsc=e=>{if(e.key==='Escape'){overlay.remove();document.removeEventListener('keydown',closeOnEsc)}};
 document.addEventListener('keydown',closeOnEsc);
}
window.WALLORA_IQ={open,livingEntry,newYearGiftEntry,openNewYearGift};
if(giftClock)clearInterval(giftClock);giftClock=setInterval(updateNewYearCountdown,1000);updateNewYearCountdown();loadGiftStandings();setInterval(loadGiftStandings,60000);
/* Re-render once so the LIVING IQ entry is mounted without changing auth or navigation. */
if(typeof render==='function')render();
})();