// Batched JSON-lines transport. Only protocol responses go to stdout.
const {createEnvironment,rng}=require('../web/engine.js');
const readline=require('node:readline');
const count=Number(process.argv[2]||16), training=process.argv[3]==='train';
if(!Number.isInteger(count)||count<1||count>128)throw Error('Invalid environment count');
const trafficCount=Number(process.argv[5]||0);
let scenarioSeed=Number(process.argv[6]||1);
const rewardProfile=process.argv[7];
let random=rng(Number(process.argv[4]||1));
const envs=Array.from({length:count},()=>createEnvironment({trafficCount, rewardProfile}));
const reset=e=>e.reset(training?random()*e.info().length:0,
 training&&trafficCount?1+Math.floor(random()*1000000):scenarioSeed);
readline.createInterface({input:process.stdin}).on('line',line=>{
 try {
  const request=JSON.parse(line);
  let response;
  if(request.cmd==='reset') {
   if(request.scenarioSeed!==undefined)scenarioSeed=request.scenarioSeed;
   if(request.seed!==undefined)random=rng(request.seed);
   response={obs:envs.map(reset)};
  } else if(request.cmd==='step') {
   if(!Array.isArray(request.actions)||request.actions.length!==count||request.actions.some(a=>!Number.isInteger(a)||a<0||a>8))throw Error('Invalid action batch');
   response=envs.map((e,i)=>{
    const result=e.step(request.actions[i]), done=result.terminated||result.truncated;
    const info={...result.info,'TimeLimit.truncated':result.truncated};
    let obs=result.observation;
    if(done){info.terminal_observation=obs;obs=reset(e);}
    return {obs,reward:result.reward,done,info};
   });
  } else throw Error('Unknown command');
  process.stdout.write(JSON.stringify(response)+'\n');
 }catch(error){process.stdout.write(JSON.stringify({error:error.message})+'\n');}
});
