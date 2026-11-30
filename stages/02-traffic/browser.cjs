const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function check() {
  const folder = path.join(__dirname, 'evaluation');
  const reference = JSON.parse(fs.readFileSync(path.join(folder, 'browser-reference.json')));
  const browser = await chromium.launch({headless: true, channel: 'chrome'});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:8765/?stage=traffic');
    await page.waitForFunction(() => !document.getElementById('start').disabled);
    await page.locator('#scenario').fill(String(reference.scenario_seed));
    await page.locator('#scenario').press('Tab');
    await page.selectOption('#rate', '20');
    await page.evaluate(() => {
      const original = RacerPolicy.predict;
      window.trafficActions = [];
      RacerPolicy.predict = (...args) => {
        const action = original(...args);
        window.trafficActions.push(action);
        return action;
      };
    });
    await page.getByRole('button', {name: 'Start lap', exact: true}).click();
    await page.waitForFunction(() => document.getElementById('status').textContent === 'Lap complete',
      undefined, {timeout: 45000});
    const {actions, metrics} = await page.evaluate(() => ({actions: window.trafficActions, metrics: env.info()}));
    assert.deepEqual(actions, reference.actions);
    for (const key of ['elapsed', 'offroad', 'progress', 'trafficCollisionSteps', 'roadsideCollisionSteps']) {
      assert.ok(Math.abs(metrics[key] - reference.metrics[key]) < 1e-8, key);
    }
    assert.deepEqual(errors, []);
    await page.screenshot({path: path.join(folder, 'browser-complete.png'), fullPage: true});
    const result = {scenario_seed: reference.scenario_seed, decisions: actions.length, ...metrics};
    fs.writeFileSync(path.join(folder, 'browser.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(result);
  } finally {
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
