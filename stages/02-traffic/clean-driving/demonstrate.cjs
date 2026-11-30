const {createEnvironment} = require('../../../common/web/engine.js');
const {action} = require('../approach-study/rule-controller.cjs');
const fs = require('node:fs');
const path = require('node:path');
const {gzipSync} = require('node:zlib');
const env = createEnvironment({trafficCount:48, rewardProfile:'zero-collision'});
const rows = [];
let successful = 0;
for (let seed = 6100001; seed <= 6100350; seed++) {
  let observation = env.reset(0, seed);
  const lap = [];
  while (true) {
    const choice = action(observation);
    lap.push([observation, choice]);
    const out = env.step(choice);
    if (out.terminated || out.truncated) {
      if (out.info.completed) { rows.push(...lap); successful++; }
      break;
    }
    observation = out.observation;
  }
}
const output = path.join(__dirname,'demonstrations.json.gz');
fs.writeFileSync(output, gzipSync(JSON.stringify({successful, attempts:350, rows})+'\n'), {flag:'wx'});
console.log({successful, examples:rows.length});
