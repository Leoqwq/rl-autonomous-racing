const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createEnvironment}=require('../../../common/web/engine.js');
const {predict}=require('../../../common/web/policy.js');
for(const seed of [11,12,13])test(`exported policy ${seed} matches PyTorch on every decision and full-lap state`,()=>{
 const policy=JSON.parse(fs.readFileSync(`common/web/models/ppo-best-${seed}.json`));
 const reference=JSON.parse(fs.readFileSync(`stages/01-no-traffic/verification/phase-one-${seed}.json`));
 const env=createEnvironment();let obs=env.reset(),last;
 for(const row of reference.trace){
  assert.deepEqual(obs.map(Math.fround),row.observation);
  const action=predict(policy,obs);assert.equal(action,row.action);
  last=env.step(action);assert.deepEqual(last.info.playerX,row.info.playerX);
  assert.equal(last.info.progress,row.info.progress);obs=last.observation;
 }
 assert.ok(last.terminated);assert.equal(last.info.frames,6856);
 assert.equal(last.info.elapsed,reference.metrics.elapsed);
});
