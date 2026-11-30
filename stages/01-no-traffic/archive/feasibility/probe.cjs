// Throwaway feasibility probe. Runs upstream update() and track construction.
// Tabular Q-learning is evidence of basic learnability, NOT a PPO validation.
const fs = require('fs');
const html=fs.readFileSync(require('path').join(__dirname,'racer-v4-audit.html'),'utf8');
const common=fs.readFileSync(require('path').join(__dirname,'racer-common-audit.js'),'utf8');
const util=common.slice(common.indexOf('var Util ='),common.indexOf('// POLYFILL'));
const constants=common.slice(common.indexOf('var KEY ='));
const core=html.slice(html.indexOf('    var fps'),html.indexOf('    Game.run({'));
function rng(seed){return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
const factory=new Function('random', `
const Math=Object.create(globalThis.Math);Math.random=random;
const noop=()=>{};
const Dom={get:()=>({getContext:()=>({})}),set:noop,show:noop,addClassName:noop,removeClassName:noop,storage:{fast_lap_time:Infinity}};
const Game={stats:noop};
${util}\n${constants}\n${core}
totalCars=0;cameraDepth=1/Math.tan(fieldOfView/2*Math.PI/180);playerZ=cameraHeight*cameraDepth;resetRoad();
let elapsed=0,progress=0,offroad=0,collisions=0;
function reset(start=0){position=start;playerX=0;speed=0;currentLapTime=0;lastLapTime=null;keyLeft=keyRight=keyFaster=keySlower=false;elapsed=progress=offroad=collisions=0;return observe();}
function observe(){return [playerX,speed/maxSpeed,findSegment(position+playerZ).curve,findSegment(position+playerZ+maxSpeed*0.5).curve];}
function advance(action){
 const steer=Math.floor(action/3)-1, pedal=action%3;
 keyLeft=steer<0;keyRight=steer>0;keyFaster=pedal===0;keySlower=pedal===2;
 let delta=0;
 for(let i=0;i<6;i++){
  const prev=position,expected=step*speed;update(step);
  let d=position-prev;if(d < -trackLength/2)d+=trackLength;if(d>trackLength/2)d-=trackLength;
  if(d<expected-1e-6)collisions++;
  delta+=d;progress+=d;elapsed+=step;if(Math.abs(playerX)>1)offroad+=step;
  if(progress>=trackLength)break;
 }
 return {obs:observe(),reward:delta/(maxSpeed*0.1)-0.15,done:progress>=trackLength};
}
return {reset,advance,observe,info:()=>({elapsed,progress:progress/trackLength,offroad,collisions,length:trackLength,maxSpeed}), curves:()=>segments.map(s=>s.curve)};
`);
const clip=(x,a,b)=>Math.max(a,Math.min(b,x));
function state(o){const x=clip(Math.round((o[0]+2)*10),0,40),v=clip(Math.round(o[1]*10),0,10),c=clip(Math.round(o[2]*2)+8,0,16);return ((x*11+v)*17+c)*9;}
function argmax(q,s,rand){let best=-Infinity,idx=0,n=0;for(let i=0;i<9;i++){if(q[s+i]>best+1e-8){best=q[s+i];idx=i;n=1;}else if(Math.abs(q[s+i]-best)<1e-8){n++;if(rand&&rand()<1/n)idx=i;}}return idx;}
function evaluate(env,policy){let o=env.reset();for(let i=0;i<4000;i++){const t=env.advance(policy(o));o=t.obs;if(t.done)break;}const info=env.info();return {...info,completed:info.progress>=1};}
const env=factory(rng(777));
// Deterministic reset / action replay checks.
const sequence=Array.from({length:1000},(_,i)=>(i*7+2)%9);
function replay(){env.reset();for(const a of sequence)env.advance(a);return JSON.stringify({o:env.observe(),i:env.info()});}
if(replay()!==replay())throw Error('Reset/replay mismatch');
// Source-based policy is ONLY a diagnostic control bound, never training labels.
function reference(o){const steer=clip(0.3*o[1]*o[2]-2*o[0],-1,1);const s=steer<-.1?0:steer>.1?2:1;const target=Math.min(1,0.93/(0.3*Math.max(Math.abs(o[2]),Math.abs(o[3]),0.1)));return s*3+(o[1]>target?2:0);}
console.log(JSON.stringify({type:'checks',replay:true,reference:evaluate(env,reference),alwaysAccelerate:evaluate(env,()=>3),random:evaluate(env,()=>Math.floor(rngRandom()*9))}));
function rngRandom(){return Math.random();}
const seeds=(process.argv[2]||'1,2,3').split(',').map(Number);
const iterations=Number(process.argv[3]||1000000);
for(const seed of seeds){
 const rand=rng(seed),train=factory(rng(777)),q=new Float32Array(41*11*17*9);let o=train.reset(),ep=0,steps=0;const start=Date.now();
 console.log(JSON.stringify({type:'before',seed,metrics:evaluate(env,x=>argmax(q,state(x)))}));
 for(let t=0;t<iterations;t++){
  const s=state(o),eps=.6*Math.max(0,1-t/(iterations*.85))+.04;
  const a=rand()<eps?Math.floor(rand()*9):argmax(q,s,rand);
  const tr=train.advance(a),ns=state(tr.obs);steps++;
  const terminated=tr.done;
  const target=tr.reward+(terminated?10:0)+(terminated?0:.98*q[ns+argmax(q,ns)]);
  q[s+a]+=.08*(target-q[s+a]);o=tr.obs;
  if(terminated||steps>=1200){ep++;steps=0;o=train.reset(rand()*train.info().length);}
  if((t+1)%250000===0){console.log(JSON.stringify({type:'progress',seed,steps:t+1,episodes:ep,seconds:(Date.now()-start)/1000,metrics:evaluate(env,x=>argmax(q,state(x)))}));}
 }
 fs.writeFileSync(__dirname+'/q-'+seed+'.bin',Buffer.from(q.buffer));
 console.log(JSON.stringify({type:'final',seed,steps:iterations,seconds:(Date.now()-start)/1000,metrics:evaluate(env,x=>argmax(q,state(x)))}));
}
