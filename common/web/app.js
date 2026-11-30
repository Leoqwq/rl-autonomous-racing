const $=id=>document.getElementById(id);
let trafficMode = new URLSearchParams(location.search).get('stage') === 'traffic';
let env;
const emptyModels = [...$('model').options].map(option => [option.text, option.value]);
let emptyModel = $('model').value;

function configureTrack() {
 $('track').value = trafficMode ? 'traffic' : 'empty';
 env = Racer.createEnvironment({trafficCount: trafficMode ? 48 : 0});
 $('track-mode').textContent = trafficMode ? 'FIXED TRACK · 48 VEHICLES' : 'FIXED TRACK · NO TRAFFIC';
 const options = trafficMode ? [['Traffic PPO', 'traffic'], ['Guarded imitation', 'clean']] : emptyModels;
 $('model').replaceChildren(...options.map(([label, value]) => new Option(label, value)));
 if (!trafficMode) $('model').value = emptyModel;
 $('model-caption').textContent = trafficMode ? 'Fine-tuned on moving traffic' : 'Saved feasibility models · same road preview';
 $('scenario-control').hidden = !trafficMode;
 $('collision-label').textContent = trafficMode ? 'Contact steps' : 'Setback steps';
 $('observation-description').textContent = trafficMode
  ? 'Speed, lateral position, road curvature, and relative positions and speeds of nearby vehicles.'
  : 'Speed, lateral position, and road curvature. The agent reads numerical game state.';
}
configureTrack();
function cleanMode() {
 return trafficMode && $('model').value === 'clean';
}
function scenarioSeed() {
 const seed = $('scenario').valueAsNumber;
 return $('scenario').checkValidity() && Number.isInteger(seed) ? seed : 3000001;
}
let policy=null,images=null,running=false,finished=false,lastTime=null,accumulator=0,loadVersion=0,pendingAction=null;
let decisionSample;
const controls=['Left','Straight','Right'],pedals=['accelerate','coast','brake'];
const originalArtwork = 'https://jakesgordon.com/games/racer/images';
function loadImage(src, timeoutMs) {
 return new Promise((resolve, reject) => {
  const img = new Image();
  const timer = setTimeout(() => {
   img.onload = img.onerror = null;
   img.removeAttribute('src');
   reject(new Error(`Image loading timed out: ${src}`));
  }, timeoutMs);
  img.onload = () => { clearTimeout(timer); resolve(img); };
  img.onerror = () => { clearTimeout(timer); reject(new Error(`Cannot load ${src}`)); };
  img.src = src;
 });
}
async function loadArtwork() {
 const sources = [
  ['assets/local', 1500],
  [originalArtwork, 4500],
  ['assets', 4500],
 ];
 for (const [directory, timeout] of sources) {
  try {
   const [background, sprites] = await Promise.all([
    loadImage(`${directory}/background.png`, timeout),
    loadImage(`${directory}/sprites.png`, timeout),
   ]);
   return {background, sprites};
  } catch (error) {
   if (directory === 'assets') throw error;
  }
 }
}
function updateDisplay(){
 const m=env.info();$('time').textContent=m.elapsed.toFixed(2);
 $('progress').textContent=`${Math.min(100,m.progress*100).toFixed(1)}%`;
 $('speed').textContent=`${(m.speed/m.maxSpeed*100).toFixed(0)}%`;
 $('offroad').textContent=`${m.offroad.toFixed(2)} s`;$('collisions').textContent=trafficMode ? m.trafficCollisionSteps + m.roadsideCollisionSteps : m.collisions;
 const percent=Math.max(0,Math.min(100,m.progress*100));
 $('progress-bar').style.width=`${percent}%`;
 document.querySelector('[role=progressbar]').setAttribute('aria-valuenow',percent.toFixed(1));
 $('action').textContent=m.lastAction===null?'Ready to drive':`${controls[Math.floor(m.lastAction/3)]} · ${pedals[m.lastAction%3]}`;
}
function draw(){
 if(images)env.render($('race'),images);
 updateDisplay();
 RacerTelemetry.draw(decisionSample ?? {observation:env.observe()});
}
function reset(){
 running=false;finished=false;accumulator=0;lastTime=null;pendingAction=null;decisionSample=null;env.reset(0, scenarioSeed());
 $('start').textContent='Start lap';$('status').textContent='Ready';
 $('result').textContent='The policy chooses a new action every 0.1 simulated seconds.';draw();
}
async function selectModel(){
 const version=++loadVersion;
 env=Racer.createEnvironment({trafficCount:trafficMode ? 48 : 0,
  rewardProfile:cleanMode() ? 'zero-collision' : undefined});
 if (trafficMode) $('model-caption').textContent=cleanMode()
  ? 'Imitation steering with simulated braking checks' : 'Fine-tuned on moving traffic';
 reset();policy=null;$('start').disabled=$('reset').disabled=true;
 $('status').textContent='Loading model…';
 try{
  const response=await fetch(trafficMode ? (cleanMode() ? 'models/traffic-imitation.json' : 'models/ppo-traffic.json') : `models/ppo-best-${$('model').value}.json`);
  if(!response.ok)throw Error(`Model request failed (${response.status})`);
  const loaded=await response.json();
  if(version!==loadVersion)return;
  RacerPolicy.predict(loaded,env.observe());policy=loaded;
  if(images){$('start').disabled=$('reset').disabled=false;$('status').textContent='Ready';}
 }catch(error){if(version===loadVersion){$('status').textContent='Load failed';$('result').textContent=error.message;}}
}
$('start').addEventListener('click',()=>{
 if(finished)reset();running=!running;lastTime=null;
 $('start').textContent=running?'Pause':'Resume';$('status').textContent=running?'AI driving':'Paused';
});
$('reset').addEventListener('click',reset);
$('model').addEventListener('change', () => {
 if (!trafficMode) emptyModel = $('model').value;
 selectModel();
});
$('track').addEventListener('change', () => {
 trafficMode = $('track').value === 'traffic';
 const url = new URL(location.href);
 if (trafficMode) url.searchParams.set('stage', 'traffic');
 else url.searchParams.delete('stage');
 history.replaceState(null, '', url);
 configureTrack();
 selectModel();
});
$('scenario').addEventListener('change',()=>{ $('scenario').value = scenarioSeed(); if (policy) reset(); });
document.addEventListener('visibilitychange',()=>{lastTime=null;accumulator=0;});
function frame(now){
 if(running&&policy&&images&&!document.hidden){
  if(lastTime!==null)accumulator+=Math.min((now-lastTime)/1000,0.25)*Number($('rate').value);
  // Round presentation to the nearest fixed physics tick. Keep the residual (including
  // negative values) so there is no clock drift; wall/simulation offset stays within half a tick.
  while(accumulator>=1/120&&running){
   accumulator-=1/60;
   if(pendingAction===null){
    const observation=env.observe();
    const proposal=RacerPolicy.predict(policy,observation);
    const paced=cleanMode() ? RacerGuard.accelerationProposal(proposal) : proposal;
    const elapsed=env.info().elapsed;
    try {
     pendingAction=cleanMode() ? RacerGuard.guardedAction(env,paced) : paced;
     decisionSample={observation, proposal, paced, executed:pendingAction, elapsed};
    } catch (error) {
     running=false;finished=true;$('start').textContent='Run again';
     decisionSample={observation, proposal, paced, executed:null, elapsed};
     $('status').textContent='Lap stopped';$('result').textContent=error.message;
     break;
    }
   }
   const out=env.stepFrame(pendingAction);
   if(out)pendingAction=null;
   if(out&&(out.terminated||out.truncated)){
    running=false;finished=true;$('start').textContent='Run again';
    $('status').textContent=out.info.completed?'Lap complete':out.truncated?'Time limit':'Contact failure';
    $('result').textContent=out.info.completed?`Valid lap: ${out.info.elapsed.toFixed(3)} s · ${out.info.offroad.toFixed(3)} s off road.`:out.truncated?'No valid lap: the 240-second time limit was reached.':'No valid lap: contact occurred.';
   }
  }
  draw();
 }
 lastTime=now;requestAnimationFrame(frame);
}
(async()=>{
 try{
  images=await loadArtwork();draw();await selectModel();requestAnimationFrame(frame);
 }catch(error){$('status').textContent='Unable to start';$('result').textContent=error.message;}
})();
