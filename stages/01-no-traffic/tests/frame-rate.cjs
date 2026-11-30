// Measures actual state changes per rendered frame, not just requestAnimationFrame calls.
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 try{
  const page=await browser.newPage();
  await page.goto('http://127.0.0.1:8765');
  await page.waitForFunction(()=>!document.getElementById('start').disabled);
  await page.evaluate(()=>{
   globalThis.inferenceMeasurements=[];
   const predict=RacerPolicy.predict;
   RacerPolicy.predict=(...args)=>{const t=performance.now();const a=predict(...args);inferenceMeasurements.push(performance.now()-t);return a;};
  });
  await page.getByRole('button',{name:'Start lap',exact:true}).click();
  const sample=await page.evaluate(()=>new Promise(resolve=>{
   let start=null,last=-1,changed=0,draws=0,firstFrame=null;
   function sample(now){
    if(start===null){start=now;firstFrame=env.info().frames;}
    const n=env.info().frames;if(n!==last&&last>=0)changed++;last=n;draws++;
    if(now-start<3000)requestAnimationFrame(sample);
    else {
     const seconds=(now-start)/1000;
     resolve({seconds,renderCallbacksPerSecond:draws/seconds,stateChangesPerSecond:changed/seconds,
      physicsStepsPerSecond:(n-firstFrame)/seconds,decisionsPerSecond:inferenceMeasurements.length/seconds,
      meanInferenceMs:inferenceMeasurements.reduce((a,b)=>a+b,0)/inferenceMeasurements.length});
    }
   }requestAnimationFrame(sample);
  }));
  console.log(JSON.stringify(sample,null,2));
  fs.writeFileSync(process.argv[2]||'stages/01-no-traffic/verification/frame-rate-after.json',JSON.stringify(sample,null,2)+'\n');
  assert.ok(sample.stateChangesPerSecond>40,'State should advance on most 60Hz screen frames, not at 10Hz');
  assert.ok(sample.decisionsPerSecond>=9&&sample.decisionsPerSecond<=11,'Policy must remain at 10Hz');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
