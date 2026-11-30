const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function check() {
  const reference = require('./evaluation.json')['guarded-imitation-accelerate'][0];
  const browser = await chromium.launch({headless: true, channel: 'chrome'});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:8765/');
    await page.selectOption('#track', 'traffic');
    await page.selectOption('#model', 'clean');
    await page.waitForFunction(() => !document.getElementById('start').disabled);
    await page.locator('#scenario').fill(String(reference.seed));
    await page.locator('#scenario').press('Tab');
    await page.selectOption('#rate','20');
    await page.getByRole('button', {name:'Start lap', exact:true}).click();
    await page.waitForFunction(() => document.getElementById('status').textContent === 'Lap complete',
      undefined, {timeout: 45000});
    const result = await page.evaluate(() => env.info());
    assert.equal(result.frames, reference.frames);
    assert.equal(result.offroad, 0);
    assert.equal(result.trafficCollisionSteps + result.roadsideCollisionSteps, 0);
    assert.deepEqual(errors, []);
    await page.screenshot({path:path.join(__dirname,'browser-complete.png'),fullPage:true});
    fs.writeFileSync(path.join(__dirname,'browser.json'),JSON.stringify({seed:reference.seed,...result},null,2)+'\n');
    console.log('Chrome matched headless lap:', result.elapsed);
  } finally {
    await browser.close();
  }
}
check().catch(e=>{console.error(e);process.exitCode=1;});
