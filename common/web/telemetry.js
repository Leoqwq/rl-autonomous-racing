const RacerTelemetry = (() => {
 const element = id => document.getElementById(id);
 const curvatureChart = element('curvature-chart');
 const previews = ['Now', '0.2 s', '0.5 s', '1 s', '2 s'];
 const curves = previews.map(label => {
  const cell = document.createElement('div');
  cell.className = 'curvature-cell';
  cell.innerHTML = '<div class="curvature-track"><i></i></div><span></span><strong></strong>';
  cell.querySelector('span').textContent = label;
  curvatureChart.append(cell);
  return {bar:cell.querySelector('i'), value:cell.querySelector('strong')};
 });
 const trafficChart = element('traffic-observations');
 const slots = Array.from({length:4}, (_,index) => {
  const row = document.createElement('div');
  row.className = 'traffic-reading';
  row.innerHTML = '<span></span><div class="traffic-gap"><div class="input-track gap-track"><i></i></div><strong></strong></div><strong></strong><strong></strong>';
  row.querySelector('span').textContent = String(index + 1);
  trafficChart.append(row);
  const [gap, side, speed] = row.querySelectorAll('strong');
  return {row, bar:row.querySelector('i'), gap, side, speed};
 });
 const steering = ['Left', 'Straight', 'Right'];
 const pedals = ['Throttle', 'Coast', 'Brake'];
 const formatAction = action => action == null ? '—' : `${steering[Math.floor(action / 3)]} · ${pedals[action % 3]}`;
 const signed = (value, places=0) => `${value > 0 ? '+' : ''}${value.toFixed(places)}`;
 const percent = value => Math.max(0, Math.min(100, value));
 let lastSample;

 function draw(sample) {
  if (sample === lastSample) return;
  lastSample = sample;
  const {observation, proposal, paced, executed, elapsed} = sample;
  const steer = executed == null ? 1 : Math.floor(executed / 3);
  const pedal = executed == null ? -1 : executed % 3;
  const angle = (steer - 1) * 35;
  element('steering-control').style.setProperty('--wheel-angle', `${angle}deg`);
  element('steering-control').classList.toggle('engaged', angle !== 0);
  element('steering-value').textContent = executed == null ? '—' : `${steering[steer]} ${signed(angle)}°`;
  [['throttle',0], ['coast',1], ['brake',2]].forEach(([id, value]) => {
   element(`${id}-control`).classList.toggle('engaged', pedal === value);
  });
  element('model-decision').textContent = formatAction(proposal);
  element('pace-row').hidden = proposal == null || paced === proposal;
  element('pace-decision').textContent = formatAction(paced);
  element('guard-row').hidden = paced == null || executed === paced;
  element('guard-decision').textContent = formatAction(executed);
  element('observation-time').textContent = proposal == null ? 'Ready' : `t = ${elapsed.toFixed(2)} s`;

  const speed = 100 * observation[1];
  const offset = 3 * observation[0];
  element('input-speed-bar').style.width = `${percent(speed)}%`;
  element('input-speed').textContent = `${speed.toFixed(0)}%`;
  element('input-offset-dot').style.left = `${percent(50 + 50 * observation[0])}%`;
  element('input-offset').textContent = signed(offset, 2);
  curves.forEach(({bar, value}, i) => {
   const normalized = Math.max(-1, Math.min(1, observation[i + 2]));
   bar.style.height = `${Math.abs(normalized) * 50}%`;
   bar.style.bottom = `${50 + Math.min(0, normalized) * 50}%`;
   value.textContent = signed(4 * observation[i + 2], 1);
  });
  element('traffic-inputs').hidden = observation.length === 7;
  let visible = 0;
  slots.forEach(({row, bar, gap, side, speed}, i) => {
   const base = 7 + 4 * i;
   const present = Boolean(observation[base]);
   row.hidden = !present;
   if (!present) return;
   visible++;
   const distance = observation[base + 1] * 18000;
   bar.style.left = `${percent((distance + 1500) / 195)}%`;
   gap.textContent = signed(distance);
   side.textContent = signed(observation[base + 2] * 6, 2);
   speed.textContent = `${signed(observation[base + 3] * 100)}%`;
  });
  element('traffic-count').textContent = visible ? `${visible} / 4 slots` : 'No vehicles in range';
 }

 return {draw};
})();
