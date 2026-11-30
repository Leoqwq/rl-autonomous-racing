const {createEnvironment} = require('../../../common/web/engine.js');
const fs = require('node:fs');
const path = require('node:path');

const targets = [-0.82, -0.55, -0.28, 0, 0.28, 0.55, 0.82];
const roadSpeed = 12000;
const clearance = 0.39;

function trafficFrom(obs, speed, x) {
  const cars = [];
  for (let i = 7; i < obs.length; i += 4) {
    if (obs[i]) cars.push({
      gap: obs[i+1] * 18000,
      x: x + obs[i+2] * 6,
      speed: speed + obs[i+3] * roadSpeed,
    });
  }
  return cars;
}

function action(obs) {
  const x = 3 * obs[0], speed = roadSpeed * obs[1], curve = 4 * obs[2];
  const cars = trafficFrom(obs, speed, x);
  let best = null;
  for (const lane of targets) {
    for (const fraction of [1, 0.85, 0.72, 0.60, 0.48, 0.36, 0.24]) {
      const targetSpeed = fraction * roadSpeed;
      let predictedSpeed = speed, travel = 0, danger = 0;
      for (let tick = 1; tick <= 24; tick++) {
        const t = tick / 10;
        travel += predictedSpeed / 10;
        predictedSpeed += Math.max(-1200, Math.min(240, targetSpeed - predictedSpeed));
        const reach = t * Math.max(0.45, speed / roadSpeed);
        const predictedX = x + Math.max(-reach, Math.min(reach, lane - x));
        for (const car of cars) {
          const gap = car.gap + car.speed * t - travel;
          if (gap < -550 || gap > 900 || predictedSpeed <= car.speed - 150) continue;
          const lateral = Math.abs(predictedX - car.x);
          const overlap = Math.max(0, 1 - lateral / clearance);
          danger = Math.max(danger, overlap * (1 - Math.abs(gap) / 1000));
        }
      }
      const value = fraction - 0.09 * Math.abs(lane - x) - 0.025 * Math.abs(lane) - 8 * danger;
      if (!best || value > best.value) best = {lane, targetSpeed, value};
    }
  }
  // Compensate for centrifugal drift and correct toward the selected lateral target.
  const steeringSignal = (best.lane - x) * 3.2 + 0.3 * obs[1] * curve;
  const steer = steeringSignal < -0.38 ? 0 : steeringSignal > 0.38 ? 2 : 1;
  const pedal = speed < best.targetSpeed - 90 ? 0 : speed > best.targetSpeed + 250 ? 2 : 1;
  return 3 * steer + pedal;
}

function drive(env, seed) {
  let observations = env.reset(0, seed);
  const actionCounts = [0, 0, 0];
  while (true) {
    const choice = action(observations);
    actionCounts[choice % 3]++;
    const step = env.step(choice);
    if (step.terminated || step.truncated) {
      return {seed, ...step.info, truncated:step.truncated, actionCounts};
    }
    observations = step.observation;
  }
}

function main() {
  const mode = process.argv[2] ?? 'validation';
  if (!['validation', 'evaluation'].includes(mode)) throw Error('Use validation or evaluation');
  const count = mode === 'validation' ? 12 : 30;
  const start = mode === 'validation' ? 5100001 : 5200001;
  const env = createEnvironment({trafficCount: 48, rewardProfile: 'zero-collision'});
  const rows = Array.from({length: count}, (_, i) => drive(env, start + i));
  fs.writeFileSync(path.join(__dirname, `rules-${mode}.json`), JSON.stringify(rows, null, 2) + '\n');
  console.log(mode, rows.map(r => r.completed ? r.elapsed.toFixed(2) : `DNF ${(r.progress*100).toFixed(1)}%`).join(', '));
}
if (require.main === module) main();

module.exports = {action};
