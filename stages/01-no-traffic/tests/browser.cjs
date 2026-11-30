// Run with a local server and Playwright installed. Exercises actual Canvas rendering.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765');
 await page.getByRole('button',{name:'Start lap',exact:true}).waitFor({state:'visible'});
 await page.waitForFunction(()=>!document.getElementById('start').disabled);
 await page.screenshot({path:'stages/01-no-traffic/verification/demo-ready.png',fullPage:true});
 const references=Object.fromEntries([11,12,13].map(seed=>[seed,JSON.parse(fs.readFileSync(`stages/01-no-traffic/verification/phase-one-${seed}.json`))]));
 const parity=await page.evaluate(async(references)=>{
  const load=src=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src;});
  const images={background:await load('assets/background.png'),sprites:await load('assets/sprites.png')};
  const results=[];
  for(const seed of [11,12,13]){
   const policy=await (await fetch(`models/ppo-best-${seed}.json`)).json();
   const a=Racer.createEnvironment(),b=Racer.createEnvironment();
   const canvas=document.createElement('canvas');let decisions=0,last;
   while(decisions<2400){
    const aa=RacerPolicy.predict(policy,a.observe()),bb=RacerPolicy.predict(policy,b.observe());
    if(aa!==bb)throw Error('Rendering changed policy action');
    const reference=references[seed].trace[decisions];
    if(!reference||aa!==reference.action)throw Error('Browser action differs from PyTorch');
    last=null;
    while(last===null){last=a.stepFrame(aa);a.render(canvas,images);}
    const expected=b.step(bb);
    for(const key of ['playerX','progress','elapsed','offroad','position','speed'])
     if(Math.abs(last.info[key]-reference.info[key])>1e-8)throw Error(`Browser metric differs from Python/Node: ${key}`);
    if(JSON.stringify(last)!==JSON.stringify(expected))throw Error('Rendering changed physics');
    decisions++;if(last.terminated||last.truncated)break;
   }
   results.push({seed,decisions,...last.info});
  }
  return results;
 },references);
 for(const result of parity){assert.equal(result.frames,6856);assert.equal(result.completed,true);}
 await page.getByRole('button',{name:'Start lap',exact:true}).click();
 await page.waitForFunction(()=>Number(document.getElementById('time').textContent)>0.2);
 await page.getByRole('button',{name:'Pause',exact:true}).click();
 const paused=await page.locator('#time').textContent();
 await page.waitForTimeout(300);assert.equal(await page.locator('#time').textContent(),paused);
 await page.getByRole('button',{name:'Reset',exact:true}).click();assert.equal(await page.locator('#time').textContent(),'0.00');
 await page.selectOption('#model','11');await page.waitForFunction(()=>!document.getElementById('start').disabled);
 await page.selectOption('#model','12');await page.waitForFunction(()=>!document.getElementById('start').disabled);
 await page.selectOption('#rate','20');await page.getByRole('button',{name:'Start lap',exact:true}).click();
 await page.waitForFunction(()=>Number(document.getElementById('time').textContent)>30);
 await page.screenshot({path:'stages/01-no-traffic/verification/demo-driving.png',fullPage:true});
 await page.waitForFunction(()=>document.getElementById('status').textContent==='Lap complete',{},{timeout:30000});
 assert.equal(await page.locator('#time').textContent(),'114.27');
 assert.equal(await page.locator('#offroad').textContent(),'0.00 s');
 await page.screenshot({path:'stages/01-no-traffic/verification/demo-complete.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:'stages/01-no-traffic/verification/demo-mobile.png',fullPage:true});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);
 fs.writeFileSync('stages/01-no-traffic/verification/browser-validation.json',JSON.stringify({browser:'Chrome',renderedVsHeadless:parity,
  uiChecks:['pause freezes clock','reset clears episode','model switching','20x full lap','mobile no horizontal overflow'],pageErrors:errors},null,2)+'\n');
 console.log(JSON.stringify({renderedVsHeadless:parity,errors},null,2));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
