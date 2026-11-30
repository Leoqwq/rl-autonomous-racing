// Episode API appended inside the upstream game's lexical scope by build_engine.py.
totalCars = 0;
cameraDepth = 1 / Math.tan(fieldOfView / 2 * Math.PI / 180);
playerZ = cameraHeight * cameraDepth;
resolution = height / 480;
resetRoad();
let frames = 0, progress = 0, offroadFrames = 0, collisions = 0, ended = false;
const trafficCount = options.trafficCount ?? 0;
const approachPenalty = options.rewardProfile === 'zero-collision-risk';
const stopOnCollision = approachPenalty || options.rewardProfile === 'zero-collision';
const rankIncidentPenalty = stopOnCollision || options.rewardProfile === 'ranked-incidents';
let collisionFailure = false;
let trafficHit = false, roadsideHit = false, trafficCollisionSteps = 0, roadsideCollisionSteps = 0;
const sensingRange = 18000;
function resetTraffic(seed) {
  const random = rng(seed);
  for (const car of cars) findSegment(car.z).cars.length = 0;
  cars = [];
  for (let n = 0; n < trafficCount; n++) {
    const z = (n + random()) * trackLength / trafficCount;
    const sprite = SPRITES.CARS[Math.floor(random() * SPRITES.CARS.length)];
    const car = {z, offset: random() * 1.6 - 0.8, sprite, speed: maxSpeed * (0.28 + 0.42 * random()),
      percent: Util.percentRemaining(z, segmentLength)};
    cars.push(car);
    findSegment(z).cars.push(car);
  }
}
function nearbyTraffic() {
  const z = Util.increase(position, playerZ, trackLength);
  const neighbors = [];
  for (const car of cars) {
    let gap = car.z - z;
    if (gap < -trackLength / 2) gap += trackLength;
    if (gap > trackLength / 2) gap -= trackLength;
    if (gap >= -1500 && gap <= sensingRange) neighbors.push({car, gap});
  }
  neighbors.sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap));
  return Array.from({length: 4}, (_, i) => {
    const neighbor = neighbors[i];
    if (!neighbor) return [0, 0, 0, 0];
    const {car, gap} = neighbor;
    return [1, gap / sensingRange, (car.offset - playerX) / 6, (car.speed - speed) / maxSpeed];
  }).flat();
}
// Gap includes a segment of margin because the game detects contact by road segment.
function closingRisk(observation) {
  let risk = 0;
  for (let i = 7; i < observation.length; i += 4) {
    if (!observation[i]) continue;
    const distance = observation[i + 1] * sensingRange;
    const separation = Math.abs(observation[i + 2]) * 6;
    const closingSpeed = -observation[i + 3] * maxSpeed;
    if (distance < -segmentLength || closingSpeed <= 0 || separation >= 0.45) continue;
    const timeToContact = Math.max(0, distance - segmentLength) / closingSpeed;
    const urgency = Math.max(0, 1 - timeToContact / 2);
    risk = Math.max(risk, urgency * urgency * (1 - separation / 0.45));
  }
  return risk;
}
let lastAction = null, decisionFrames = 0, decisionDelta = 0, decisionPenalty = 0;
const maxFrames = Math.round((options.maxSeconds ?? 240) * fps);
if (!Number.isFinite(maxFrames) || maxFrames < 1) throw Error('Invalid maxSeconds');

function observe() {
  // Float32 conversion happens at the policy boundary, just as in Python.
  const road = [playerX / 3, speed / maxSpeed,
    ...[0, 0.2, 0.5, 1, 2].map(t => findSegment(position + playerZ + maxSpeed * t).curve / 4)];
  return trafficCount ? road.concat(nearbyTraffic()) : road;
}
function info() {
  return {elapsed: frames / fps, frames, progress: progress / trackLength,
    offroad: offroadFrames / fps, collisions, length: trackLength, maxSpeed,
    completed: !collisionFailure && progress >= trackLength, position, playerX, speed, lastAction, ...(trafficCount ? {trafficCollisionSteps, roadsideCollisionSteps} : {})};
}
function resetEpisode(start = 0, trafficSeed = 1) {
  if (!Number.isFinite(start) || start < 0 || start >= trackLength) throw Error('Invalid reset position');
  position = start; playerX = 0; speed = 0; currentLapTime = 0; lastLapTime = null;
  keyLeft = keyRight = keyFaster = keySlower = false;
  skyOffset = hillOffset = treeOffset = 0;
  frames = progress = offroadFrames = collisions = 0; ended = false; lastAction = null;
  decisionFrames = decisionDelta = 0;
  trafficCollisionSteps = roadsideCollisionSteps = 0;
  collisionFailure = false;
  if (trafficCount) resetTraffic(trafficSeed);
  return observe();
}
// One physical step for the browser. Hold the chosen action for six steps.
// Return the same RL transition as step() only at a decision boundary or episode end.
function stepFrame(action) {
  if (!Number.isInteger(action) || action < 0 || action > 8) throw Error('Invalid action: expected integer 0..8');
  if (ended) throw Error('Episode ended: call reset before step');
  if (decisionFrames > 0 && action !== lastAction) throw Error('Cannot change action inside a decision');
  if (decisionFrames === 0) {
    lastAction = action;
    const steer = Math.floor(action / 3) - 1, pedal = action % 3;
    keyLeft = steer < 0; keyRight = steer > 0; keyFaster = pedal === 0; keySlower = pedal === 2;
    decisionDelta = 0;
    decisionPenalty = 0;
  }
  const previous = position, expected = step * speed;
  trafficHit = roadsideHit = false;
  update(step);
  if (trafficHit) trafficCollisionSteps++;
  if (roadsideHit) roadsideCollisionSteps++;
  let d = position - previous;
  if (d < -trackLength / 2) d += trackLength;
  if (d > trackLength / 2) d -= trackLength;
  if (trafficHit) d = Math.min(d, expected);
  if (d > expected + 1e-6) throw Error('Forward progress exceeded physical movement');
  if (d < expected - 1e-6) collisions++;
  progress += d; decisionDelta += d; frames++; decisionFrames++;
  const offroad = Math.abs(playerX) > 1;
  if (offroad) offroadFrames++;
  if (trafficCount && rankIncidentPenalty) {
    // Charge the highest incident once per decision, including partial final decisions.
    const incident = offroad ? 3 : (trafficHit || roadsideHit) ? 2.5 : 0;
    decisionPenalty = Math.max(decisionPenalty, incident);
  } else if (trafficCount) {
    decisionPenalty += (trafficHit ? 0.8 : 0) + (roadsideHit ? 0.4 : 0) + (offroad ? 0.04 : 0);
  }
  collisionFailure = stopOnCollision && (trafficHit || roadsideHit);
  const completed = !collisionFailure && progress >= trackLength;
  const terminated = completed || collisionFailure;
  const truncated = !terminated && frames >= maxFrames;
  ended = terminated || truncated;
  if (decisionFrames < 6 && !ended) return null;
  decisionFrames = 0;
  const observation = observe();
  const riskCost = approachPenalty ? 2 * closingRisk(observation) : 0;
  return {observation, reward: decisionDelta / (maxSpeed * 0.1) - 0.15 - decisionPenalty - riskCost + (completed ? 10 : 0) - (collisionFailure ? 25 : 0),
    terminated, truncated, info: info()};
}
function stepEpisode(action) {
  if (decisionFrames !== 0) throw Error('Cannot batch step during a partial decision');
  let result = null;
  while (result === null) result = stepFrame(action);
  return result;
}
function brakingAction() {
  const curve = findSegment(position + playerZ).curve;
  const signal = -4 * playerX + 0.3 * (speed / maxSpeed) * curve;
  return signal < -0.38 ? 2 : signal > 0.38 ? 8 : 5;
}
// Test one decision followed by braking to a stop using the actual game updates.
function canBrakeAfter(action) {
  if (decisionFrames !== 0 || ended || !stopOnCollision) throw Error('Preview requires an active strict episode');
  const vehicleState = cars.map(car => [car.z, car.offset, car.percent]);
  const occupied = new Map();
  for (const car of cars) {
    const segment = findSegment(car.z);
    if (!occupied.has(segment)) occupied.set(segment, segment.cars.slice());
  }
  const state = [position, playerX, speed, currentLapTime, lastLapTime, keyLeft, keyRight, keyFaster, keySlower,
    skyOffset, hillOffset, treeOffset, frames, progress, offroadFrames, collisions, ended, lastAction,
    decisionFrames, decisionDelta, decisionPenalty, collisionFailure, trafficHit, roadsideHit,
    trafficCollisionSteps, roadsideCollisionSteps, Dom.storage.fast_lap_time];
  const originalOffroadFrames = offroadFrames;
  const hudValues = Object.values(hud).map(item => item.value);
  try {
    let out = stepEpisode(action);
    while (!out.terminated && !out.truncated && speed > 0) {
      out = stepEpisode(brakingAction());
    }
    return {safe: !collisionFailure && offroadFrames === originalOffroadFrames};
  } finally {
    for (const car of cars) findSegment(car.z).cars.length = 0;
    cars.forEach((car, i) => { [car.z, car.offset, car.percent] = vehicleState[i]; });
    for (const [segment, members] of occupied) segment.cars.push(...members);
    [position, playerX, speed, currentLapTime, lastLapTime, keyLeft, keyRight, keyFaster, keySlower,
      skyOffset, hillOffset, treeOffset, frames, progress, offroadFrames, collisions, ended, lastAction,
      decisionFrames, decisionDelta, decisionPenalty, collisionFailure, trafficHit, roadsideHit,
      trafficCollisionSteps, roadsideCollisionSteps, Dom.storage.fast_lap_time] = state;
    Object.values(hud).forEach((item, i) => { item.value = hudValues[i]; });
  }
}
function draw(target, images) {
  canvas = target; ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas 2D context unavailable');
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  background = images.background; sprites = images.sprites;
  render();
}
resetEpisode();
return {reset: resetEpisode, step: stepEpisode, stepFrame, observe, info, canBrakeAfter, brakingAction, render: draw};
