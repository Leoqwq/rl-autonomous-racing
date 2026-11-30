const test = require('node:test');
const assert = require('node:assert/strict');
const {createEnvironment} = require('../../common/web/engine.js');

test('seeded traffic resets restore observations and a collision trajectory', () => {
  const env = createEnvironment({trafficCount: 48});
  function run(seed) {
    const initial = env.reset(0, seed);
    assert.equal(initial.length, 23);
    let info;
    for (let i = 0; i < 500; i++) {
      const transition = env.step(3);
      assert.ok(transition.observation.every(x => Number.isFinite(x) && Math.abs(x) <= 1));
      info = transition.info;
    }
    return {initial, info};
  }
  const first = run(2000001);
  assert.ok(first.info.trafficCollisionSteps > 0);
  assert.deepEqual(run(2000001), first);
  assert.notDeepEqual(run(2000002), first);
});

test('browser single frames match batched traffic transitions', () => {
  const batch = createEnvironment({trafficCount: 48});
  const frames = createEnvironment({trafficCount: 48});
  batch.reset(0, 2000002);
  frames.reset(0, 2000002);
  for (let i = 0; i < 500; i++) {
    const action = i % 30 === 0 ? 0 : 3;
    let actual = null;
    while (actual === null) actual = frames.stepFrame(action);
    assert.deepEqual(actual, batch.step(action));
  }
});

test('ranked incident costs prioritize leaving the road and preserve the trajectory', () => {
  const original = createEnvironment({trafficCount: 48});
  const ranked = createEnvironment({trafficCount: 48, rewardProfile: 'ranked-incidents'});
  original.reset(0, 2000001);
  ranked.reset(0, 2000001);
  let previous = ranked.info();
  let offRoadChecked = false;
  let contactChecked = false;
  for (let i = 0; i < 1200; i++) {
    const action = i < 550 ? 3 : 0;
    const control = original.step(action);
    const candidate = ranked.step(action);
    assert.deepEqual(candidate.observation, control.observation);
    assert.deepEqual(candidate.info, control.info);
    const {info} = candidate;
    const offRoad = info.offroad > previous.offroad;
    const traffic = info.trafficCollisionSteps - previous.trafficCollisionSteps;
    const roadside = info.roadsideCollisionSteps - previous.roadsideCollisionSteps;
    const offRoadSteps = Math.round((info.offroad - previous.offroad) * 60);
    const previousCost = traffic * 0.8 + roadside * 0.4 + offRoadSteps * 0.04;
    const newCost = offRoad ? 3 : traffic || roadside ? 2.5 : 0;
    assert.ok(Math.abs(candidate.reward - control.reward - previousCost + newCost) < 1e-8);
    offRoadChecked ||= offRoad;
    contactChecked ||= traffic > 0 && !offRoad;
    previous = info;
    if (candidate.terminated || candidate.truncated) break;
  }
  assert.ok(offRoadChecked && contactChecked);
});

test('strict collision handling ends on the first contact with no lap credit', () => {
  const env = createEnvironment({trafficCount: 48, rewardProfile: 'zero-collision'});
  env.reset(0, 2000001);
  for (let i = 0; i < 1000; i++) {
    const result = env.step(3);
    if (!result.terminated) continue;
    assert.equal(result.truncated, false);
    assert.equal(result.info.completed, false);
    assert.equal(result.info.trafficCollisionSteps + result.info.roadsideCollisionSteps, 1);
    assert.ok(result.reward < -25);
    assert.throws(() => env.step(3), /reset/);
    env.reset(0, 2000001);
    assert.equal(env.info().trafficCollisionSteps, 0);
    assert.equal(env.info().roadsideCollisionSteps, 0);
    return;
  }
  assert.fail('Expected the straight-acceleration policy to collide');
});

test('closing risk changes reward before contact while preserving strict episode behavior', () => {
  const control = createEnvironment({trafficCount: 48, rewardProfile: 'zero-collision'});
  const shaped = createEnvironment({trafficCount: 48, rewardProfile: 'zero-collision-risk'});
  control.reset(0, 2000001);
  shaped.reset(0, 2000001);
  let sawAdvanceWarning = false;
  for (let i = 0; i < 1000; i++) {
    const a = control.step(3);
    const b = shaped.step(3);
    assert.deepEqual({...a, reward: b.reward}, b);
    assert.ok(b.reward <= a.reward && a.reward - b.reward <= 2 + 1e-9);
    if (!b.terminated && b.reward < a.reward) sawAdvanceWarning = true;
    if (b.terminated || b.truncated) break;
  }
  assert.ok(sawAdvanceWarning);
});

test('braking previews restore player, traffic and episode counters', () => {
  const spec = {trafficCount: 48, rewardProfile: 'zero-collision'};
  const normal = createEnvironment(spec);
  const previewed = createEnvironment(spec);
  normal.reset(0, 6300001);
  previewed.reset(0, 6300001);
  for (let i = 0; i < 600; i++) {
    for (const candidate of [0, 3, 6, previewed.brakingAction()]) {
      previewed.canBrakeAfter(candidate);
    }
    const action = i % 19 === 0 ? 0 : 3;
    const expected = normal.step(action);
    assert.deepEqual(previewed.step(action), expected);
    if (expected.terminated || expected.truncated) break;
  }
});
