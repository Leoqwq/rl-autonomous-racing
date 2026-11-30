const {createEnvironment} = require('../../../common/web/engine.js');
const {predict} = require('../../../common/web/policy.js');
const {action} = require('../approach-study/rule-controller.cjs');
const {guardedAction, accelerationProposal} = require('../../../common/web/guard.js');
const fs = require('node:fs');
const path = require('node:path');

const trained = JSON.parse(fs.readFileSync(path.join(__dirname, 'imitation.json')));
const candidates = {
  'imitation': {policy: obs => predict(trained, obs), guard: false},
  'rules': {policy: action, guard: false},
  'guarded-imitation': {policy: obs => predict(trained, obs), guard: true},
  'guarded-rules': {policy: action, guard: true},
  'guarded-imitation-accelerate': {
    policy: obs => accelerationProposal(predict(trained, obs)),
    guard: true,
  },
};

function drive(seeds, {policy, guard}) {
  const env = createEnvironment({trafficCount:48, rewardProfile:'zero-collision'});
  return seeds.map(seed => {
    let observation = env.reset(0, seed);
    let interventions = 0;
    while (true) {
      const proposed = policy(observation);
      const chosen = guard ? guardedAction(env, proposed) : proposed;
      if (chosen !== proposed) interventions++;
      const out = env.step(chosen);
      if (out.terminated || out.truncated) return {seed, ...out.info, truncated:out.truncated, interventions};
      observation = out.observation;
    }
  });
}

function main() {
  const mode = process.argv[2] ?? 'validation';
  if (!['validation', 'evaluation'].includes(mode)) throw Error('Unknown split');
  const base = mode === 'validation' ? 6200001 : 6300001;
  const seeds = Array.from({length:mode==='validation' ? 12 : 60}, (_, i) => base+i);
  const names = process.argv.slice(3);
  const results = {};
  for (const name of names.length ? names : Object.keys(candidates)) {
    const rows = drive(seeds, candidates[name]);
    results[name] = rows;
    const times = rows.filter(r=>r.completed).map(r=>r.elapsed).sort((a,b)=>a-b);
    console.log(name, times.length, '/', rows.length, 'median', times.length ?
      (times[Math.floor(times.length/2)]+times[Math.floor((times.length-1)/2)])/2 : null,
      'contacts', rows.filter(r=>r.trafficCollisionSteps||r.roadsideCollisionSteps).length);
  }
  fs.writeFileSync(path.join(__dirname,`${mode}.json`), JSON.stringify(results,null,2)+'\n');
}
if(require.main===module) main();
