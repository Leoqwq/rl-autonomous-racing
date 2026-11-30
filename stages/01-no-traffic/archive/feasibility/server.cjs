const {factory,rng}=require('./environment.cjs');
const readline=require('readline');
const n=Number(process.argv[2]||16),training=process.argv[3]==='train';
const random=rng(Number(process.argv[4]||1));
const envs=Array.from({length:n},()=>factory(rng(777)));
function reset(e){return e.reset(training?random()*e.info().length:0);}
readline.createInterface({input:process.stdin}).on('line',line=>{
 const request=JSON.parse(line);
 if(request.cmd==='reset'){process.stdout.write(JSON.stringify({obs:envs.map(reset)})+'\n');return;}
 const out=envs.map((e,i)=>{
  const t=e.advance(request.actions[i]);const m=e.info();
  const truncated=!t.done&&m.elapsed>=240;
  let info={...m,completed:t.done,'TimeLimit.truncated':truncated};
  const done=t.done||truncated;
  let obs=t.obs;
  if(done){info.terminal_observation=t.obs;obs=reset(e);}
  return {obs,reward:t.reward+(t.done?10:0),done,info};
 });
 process.stdout.write(JSON.stringify(out)+'\n');
});
