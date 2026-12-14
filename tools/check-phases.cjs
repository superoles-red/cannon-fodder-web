// Usage: node tools/check-phases.cjs URL campaign.zip
// Isolated browser contexts. Launch every phase without writing story progress.
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright'),assert=require('node:assert/strict');
const [url,zip]=process.argv.slice(2);
const id=/2[.]zip$/i.test(zip)?2:1;
(async()=>{
 const browser=await pw.chromium.launch();
 let total=0,missing=[];
 async function worker(offset){
  const ctx=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:390,height:844},deviceScaleFactor:1});
  const page=await ctx.newPage();
  page.on('pageerror',e=>console.log('ERROR',e.message.slice(0,120)));
  page.setDefaultTimeout(12000);
  await page.goto(url);
  await page.setInputFiles('#file',zip);
  await page.locator('#missions').waitFor();
  const levels=await page.evaluate(()=>{CFRun.testMode(true);return CFRun.missions.flatMap((m,i)=>m.Phases.map((p,j)=>({number:i+1,step:j+1})))});
  assert.equal(levels.length,72);
  const profile=()=>page.evaluate(()=>localStorage.getItem('cf-career-v1-'+Module.gameId));
  const before=await profile();
  for(const item of levels.filter((_,i)=>i%2===offset)){
   try{
    const loading=page.waitForEvent('domcontentloaded');
    await page.evaluate(item=>CFRun.restart({...item,mode:'practice'}),item);
    await loading;
    await page.locator('#squad').waitFor();
    // Alternate orientation and aspect ratio within each campaign.
    const [width,height]=[[390,844],[844,390],[360,800],[800,360],[768,1024],[1024,768]][(total+offset*2)%6];
    await page.setViewportSize({width,height});
    await page.waitForFunction(([w,h])=>{
      const f=CFPad.view;
      if (!f || Math.abs(f.scale-Math.min(w/272,h/200))>.0001) return false;
      const span=(start,extent,length)=>(Math.min(length,start+extent*f.scale)-Math.max(start,0))/f.scale;
      return span(f.l,f.mw,w)>=Math.min(272,CFPad.state.mapW)-1 &&
             span(f.t,f.mh,h)>=Math.min(200,CFPad.state.mapH)-1;
    },[width,height],{timeout:3500});
    const state=await page.evaluate(()=>{
     const {mission,phase}=document.querySelector('#mode-label').dataset;
     return [Module.gameId,CFRun.mode,+mission,+phase,CFPad.state.mapW,CFPad.state.mapH];
    });
    assert.deepEqual(state.slice(0,4),[id,'practice',item.number,item.step]);
    assert(state[4]>0 && state[5]>0);
    assert.equal(await profile(),before);
    console.log('OK',...state);
    total++;
   }catch(e){
    missing.push(item);console.log('FAIL',JSON.stringify(item),e.message.slice(0,250));
    if(missing.length>=4)break;
   }
  }
  await ctx.close();
 }
 try{await Promise.all([worker(0),worker(1)]);console.log('Started',total,'of 72. Failures',missing);assert.equal(total,72);}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
