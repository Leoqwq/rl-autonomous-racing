const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createEnvironment}=require('../../../common/web/engine.js');
const {factory,rng}=require('../archive/feasibility/environment.cjs');

test('matches archived dynamics over varied actions and roadside collisions',()=>{
 const env=createEnvironment(),old=factory(rng(777));env.reset();old.reset();
 const random=rng(32); let losses=0;
 for(let i=0;i<2000;i++){
  const a=i<1000?Math.floor(random()*9):0,actual=env.step(a),expected=old.advance(a);
  assert.deepEqual(actual.observation,expected.obs);
  assert.equal(actual.info.progress,old.info().progress);
  assert.ok(Math.abs(actual.reward-expected.reward)<1e-12);
  losses=actual.info.collisions;
 }
 assert.ok(losses>0,'trajectory exercises collisions, not only free driving');
});

test('reset returns identical state and removes episode/action history',()=>{
 const env=createEnvironment(),obs=env.reset();const first=env.step(0);
 for(let i=0;i<20;i++)env.step(6);
 assert.deepEqual(env.reset(),obs);assert.deepEqual(env.step(0),first);
});

test('timeout is truncation, never a successful short lap',()=>{
 const env=createEnvironment({maxSeconds:0.2});env.reset();
 assert.equal(env.step(4).truncated,false);
 const out=env.step(4);assert.equal(out.truncated,true);assert.equal(out.terminated,false);
 assert.equal(out.info.completed,false);assert.equal(out.info.elapsed,0.2);
 assert.throws(()=>env.step(4),/reset/);env.reset();assert.equal(env.step(4).truncated,false);
});

test('reject invalid actions and reset positions without corrupting state',()=>{
 const env=createEnvironment();const before=env.observe();
 for(const a of [-1,9,NaN,1.2,'3'])assert.throws(()=>env.step(a),/action/);
 for(const p of [-1,Infinity,env.info().length])assert.throws(()=>env.reset(p),/position/);
 assert.deepEqual(env.observe(),before);
});

test('crossing coordinate zero does not count as a complete lap',()=>{
 const env=createEnvironment();env.reset(env.info().length-1);
 for(let i=0;i<10;i++) {const out=env.step(3);assert.equal(out.terminated,false);}
 assert.ok(env.info().progress<0.01);
});

test('individual physical frames match batched steps including partial terminal action',()=>{
 const policy=JSON.parse(require('node:fs').readFileSync('common/web/models/ppo-best-12.json'));
 const {predict}=require('../../../common/web/policy.js');
 const smooth=createEnvironment(),batched=createEnvironment();let terminal=false;
 while(!terminal){
  const action=predict(policy,batched.observe()),expected=batched.step(action);
  const before=smooth.info().frames;let result=null,count=0;
  while(result===null){
   result=smooth.stepFrame(action);count++;
   assert.equal(smooth.info().frames,before+count);
   assert.ok(count<=6);
  }
  assert.deepEqual(result,expected);terminal=result.terminated||result.truncated;
 }
 assert.equal(smooth.info().frames,6856);
});

test('frame stepping locks each decision and reset clears unfinished action',()=>{
 const e=createEnvironment();const initial=e.reset();
 assert.equal(e.stepFrame(0),null);assert.equal(e.info().frames,1);
 assert.throws(()=>e.stepFrame(6),/action/);
 assert.throws(()=>e.step(0),/partial/);
 assert.deepEqual(e.reset(),initial);
 assert.deepEqual(e.step(3),createEnvironment().step(3));
 const short=createEnvironment({maxSeconds:1/60});
 const result=short.stepFrame(4);assert.equal(result.truncated,true);
 assert.equal(result.info.frames,1);assert.throws(()=>short.stepFrame(4),/reset/);
});
