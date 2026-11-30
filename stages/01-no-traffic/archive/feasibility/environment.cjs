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
function observe(){return [playerX/3,speed/maxSpeed,...[0,0.2,0.5,1,2].map(t=>findSegment(position+playerZ+maxSpeed*t).curve/4)];}
function advance(action){
 const steer=Math.floor(action/3)-1, pedal=action%3;
 keyLeft=steer<0;keyRight=steer>0;keyFaster=pedal===0;keySlower=pedal===2;
 let delta=0;
 for(let i=0;i<6;i++){
  const prev=position,expected=step*speed;update(step);
  let d=position-prev;if(d < -trackLength/2)d+=trackLength;if(d>trackLength/2)d-=trackLength;
  if(d>expected+1e-6)throw Error('Unexpected forward progress beyond physics');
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

module.exports={factory,rng};
