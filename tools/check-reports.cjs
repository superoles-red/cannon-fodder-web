// node tools/check-reports.cjs URL chromium|webkit campaign.zip [screenshot-directory]
// F10 accelerates the battle in this isolated browser only. The engine runs
// the real service animations, promotions, checkpoints and transitions.
const assert = require('node:assert/strict');
const {mkdirSync} = require('node:fs');
const {join} = require('node:path');
const pw = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const [url,engine,file,output] = process.argv.slice(2);
async function run() {
  const browser=await pw[engine].launch();
  const page=await browser.newPage({
    ...pw.devices[engine==='webkit'?'iPhone 13':'Pixel 7'],serviceWorkers:'block',
    viewport:{width:390,height:844},deviceScaleFactor:1
  });
  page.setDefaultTimeout(22000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const el=id=>page.locator('#'+id);
  const tap=async (...ids)=>{ for (const id of ids) await el(id).tap(); };
  const shot=async name=>{if(output) await page.screenshot({path:join(output,name+'.png')});};
  const profile=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cf-career-v1-'+Module.gameId)));
  const battle=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cf-career-v1-'+Module.gameId+'-battle')));
  const start=async()=>{
    await page.waitForFunction(()=>['flight','brief'].includes(document.querySelector('#player').dataset.scene));
    await page.evaluate(()=>document.querySelector('#skip').click());
    await el('objectives').waitFor();
    await tap('advance');
    await page.waitForFunction(()=>CFPad.state?.enabled);
  };
  const finish=async()=>{
    await el('canvas').focus();
    await page.keyboard.press('F10');
  };
  const report=async (roll,delay=1500)=>{
    const attr=roll==='victory'?'data-scene':'data-roll';
    const button=page.locator('#player['+attr+'="'+roll+'"] #skip:enabled');
    await button.waitFor();
    assert.equal(await button.innerText(),'Дальше');
    assert(await el('menu-key').isHidden());
    await page.waitForTimeout(750);
    const {width,height}=page.viewportSize();
    for (let i=0;i<3;++i) await page.touchscreen.tap(width/2,height/2);
    await page.mouse.click(width/3,height/3);
    await page.waitForTimeout(delay);
    assert(await button.isVisible(),'Background or timer skipped '+roll);
    await shot(roll+'-'+delay);
    await button.tap();
  };
  const decline=async id=>{
    const before=await el('hub').innerText();
    await tap(id);
    assert.deepEqual(await page.locator('#hub-foot button').allTextContents(),['Да','Нет']);
    assert((await el('confirm').boundingBox()).x < (await el('decline').boundingBox()).x);
    await shot(id+'-'+(await profile()).current.mMissionNumber);
    await tap('decline');
    assert.equal(await el('hub').innerText(),before);
  };
  try {
    if(output) mkdirSync(output,{recursive:true});
    await page.route('**/app.js*',async route=>{
      const response=await route.fetch();
      const code=await response.text();
      await route.fulfill({response,body:code.replace('CFRun.prepare(part,args);',
        '{ args.push("--cheats"); CFRun.prepare(part,args); }')});
    });
    await page.goto(url);
    await el('import').waitFor();
    await el('file').setInputFiles(file);
    await el('missions').waitFor();
    const first=await profile();
    await tap('advance','confirm');
    await start();
    const entry=await page.evaluate(()=>CFRun.current);
    await finish();
    await report('promoted',13000);
    await el('next-stage').waitFor();
    assert.equal(await el('hub-title').innerText(),'Миссия выполнена');
    const saved=await profile();
    assert.equal(saved.current.mMissionNumber,2);
    assert.equal(saved.current.mMission_Phase,1);
    assert.equal(await battle(),null);
    assert.equal(await page.evaluate(()=>CFRun.current.mMissionNumber),2);
    assert.match(await el('hub-tabs').innerText(),/Миссия 1/);
    await shot('won');
    for (const id of ['next-stage','try-again','report-home']) await decline(id);
    assert.deepEqual(await profile(),saved);
    await tap('try-again','confirm');
    await start();
    assert.equal(await page.evaluate(()=>CFRun.mode),'replay');
    assert.deepEqual(await page.evaluate(()=>CFRun.current.mMission_Troops),entry.mMission_Troops);
    await finish();
    await report('promoted');
    await el('next-stage').waitFor();
    assert.deepEqual(await profile(),saved,'Replay changed the mission result');
    await tap('next-stage','confirm');
    await page.setViewportSize({width:844,height:390});
    await start();
    assert.equal(await page.evaluate(()=>CFRun.mode),'story');
    assert.equal((await profile()).current.mMissionNumber,2);
    assert.deepEqual((await profile()).record,saved.record);
    console.log('PASS',engine,'mission, service, cancellation and isolated retry');
    await finish();
    await el('next-stage').waitFor();
    assert.equal(await el('hub-title').innerText(),'Этап пройден');
    await shot('phase');
    await decline('next-stage');
    await tap('next-stage','confirm');
    await start();
    assert.equal(await page.evaluate(()=>CFRun.current.mMission_Phase),2);
    console.log('PASS',engine,'next phase');
    // Close in the gap between the in-game banner and the full report.
    await finish();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('cf-career-v1-'+Module.gameId+'-battle'))?.format==='victory-1');
    const pending=await battle();
    const after=await page.evaluate(()=>CFRun.missions[1].Phases.length===2?[3,1]:[2,3]);
    assert.deepEqual([pending.next.mMissionNumber,pending.next.mMission_Phase],after);
    await page.reload();
    await el('missions').waitFor();
    const recovered=await profile();
    assert.deepEqual([recovered.current.mMissionNumber,recovered.current.mMission_Phase],after);
    assert.equal(await battle(),null);
    assert.equal(await page.evaluate(()=>CFRun.resume),false);
    await page.reload();
    await el('missions').waitFor();
    assert.deepEqual((await profile()).record,recovered.record);
    console.log('PASS',engine,'interrupted victory, next checkpoint and no double credit');
    // Both campaigns are now at the last phase of a mission. Exercise
    // the two exits separately, using the same pre-victory checkpoint.
    for (const viaList of [true,false]) {
      if (!viaList) {
        await page.evaluate(d=>CFRun.replace(d),recovered);
        await page.waitForFunction(n=>window.CFRun?.current?.mMissionNumber===n,after[0]);
      }
      await tap('advance','confirm');
      await start();
      await finish();
      await report('promoted');
      await el('next-stage').waitFor();
      const target=after[0]+1;
      assert.equal((await profile()).current.mMissionNumber,target);
      assert.equal(await battle(),null);
      if (viaList) {
        await tap('report-home','confirm');
        await el('mission-'+target).waitFor();
        assert.equal(await el('mission-'+target).getAttribute('aria-current'),'step');
        await tap('hub-back','advance');
        assert.match(await el('hub-body').innerText(),new RegExp('Миссия '+target+' · Этап 1'));
        await tap('confirm');
      } else await tap('next-stage','confirm');
      await start();
      await page.waitForFunction(()=>JSON.parse(localStorage.getItem('cf-career-v1-'+Module.gameId+'-battle'))?.ticks>0);
      const fresh=await battle();
      assert.deepEqual([fresh.number,fresh.step],[target,1]);
      assert.equal(fresh.token,(await profile()).token);
      console.log('PASS',engine,viaList?'mission list to camp':'direct continuation',target,1);
    }
    // Seed the final phase with a casualty from earlier in the same mission.
    await page.evaluate(d=>{
      const n=CFRun.missions.length,s=d.current;
      s.mMissionNumber=n;
      s.mMission_Phase=CFRun.missions[n-1].Phases.length;
      s.mHeroesAtStart=0;
      s.mHeroes=[{mRank:0,mKills:0,mRecruitID:s.mRecruit_NextID++}];
      --s.mRecruits_Available_Count;
      d.started=true;
      d.token='last-phase';
      const key='cf-career-v1-'+Module.gameId;
      localStorage.setItem(key,JSON.stringify(d));
      CFRun.restart({mode:'story',auto:true});
    },first);
    await start();
    await finish();
    await report('fallen',9500);
    await report('promoted');
    await report('victory');
    await el('next-stage').waitFor();
    assert.equal(await el('hub-title').innerText(),'Кампания завершена');
    assert((await profile()).complete);
    await shot('final');
    await decline('report-home');
    await tap('report-home','confirm');
    await el('mission-1').waitFor();
    assert((await profile()).complete);
    assert.deepEqual(errors,[]);
    console.log('PASS',engine,'fallen, promotions, campaign victory and mission list');
  } catch (e) {
    await shot('error');
    console.error(await page.locator('body').innerText().catch(()=>''),errors);
    throw e;
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
