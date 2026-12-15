// node tools/check-mobile.cjs URL chromium|webkit archive1.zip archive2.zip
// Isolated storage. Intercept system pickers and sharing before any gestures.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const pw = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const [url, engine, first, second] = process.argv.slice(2);

async function run() {
  const root = new URL('./', url).href;
  const browser = await pw[engine].launch();
  try {
    const page = await browser.newPage({
      ...pw.devices[engine==='webkit' ? 'iPhone 13' : 'Pixel 7'],
      viewport:{width:390,height:844}, deviceScaleFactor:1, acceptDownloads:true
    });
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(18000);
    const el=id=>page.locator('#'+id);
    const tap=async (...ids)=>{for (const id of ids) await el(id).tap();};
    const camp=async id=>{
      await el('missions').waitFor();
      assert.equal(await page.evaluate(()=>Module.gameId),id);
    };
    await page.addInitScript(()=>{
      window.shared=[];
      window.showSaveFilePicker=undefined;
      Object.defineProperties(navigator,{
        canShare:{value:({files})=>files[0].type!=='application/json'},
        share:{value:async ({url,files})=>shared.push(url||files[0])}
      });
    });
    await page.goto(root);
    await el('import').waitFor();
    await el('file').setInputFiles([first,second]);
    await camp(1);
    assert.equal(await el('preferences').count(),0);
    await tap('menu-key','back');
    assert.match(await el('hub-body').innerText(),/Cannon Fodder 2/);
    await tap('decline');
    assert.equal(await page.evaluate(()=>localStorage.getItem('cf-last-part')),'1');
    await tap('back','confirm');
    await camp(2);
    await page.goto(root);
    await camp(2);
    await tap('menu-key','back','confirm');
    await camp(1);
    await page.goto(root+'?manage');
    await el('sequel').waitFor();
    await page.goto(root);
    await camp(1);

    await tap('menu-key','records','export-career');
    const saved=await page.evaluate(async()=>JSON.parse(await shared[0].text()));
    assert.equal(saved.profile.part,1);
    const event=page.waitForEvent('download');
    await tap('download-backup');
    const data=readFileSync(await (await event).path());
    assert.deepEqual(JSON.parse(data),saved);
    await tap('hub-back');
    const pending=page.waitForEvent('filechooser');
    await tap('import-career');
    await (await pending).setFiles({name:'backup.txt',mimeType:'text/plain',buffer:data});
    await el('confirm').waitFor();
    await tap('hub-back','share-build','share-link','share-zip');
    assert.deepEqual(await page.evaluate(()=>[shared[1],shared[2].name,shared[2].size]),
      [root,'Cannon Fodder.zip',readFileSync(first).length]);
    await tap('hub-back');
    await page.evaluate(()=>{
      window.showSaveFilePicker=async()=>({createWritable:async()=>({
        write:async file=>{window.picked=JSON.parse(await file.text());},
        close:async()=>{window.committed=true;}
      })});
    });
    await tap('export-career');
    await page.waitForFunction(()=>window.committed);
    assert.deepEqual(await page.evaluate(()=>picked),saved);
    await tap('hub-back','game-options','intro','settings-done','menu-close');
    await page.reload();
    await tap('skip');
    await camp(1);
    await tap('advance','confirm');
    await page.waitForFunction(()=>['flight','brief'].includes(document.querySelector('#player').dataset.scene));
    await page.evaluate(()=>document.querySelector('#skip').click());
    await el('objectives').waitFor();
    await tap('advance');
    await el('squad').waitFor();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('cf-career-v1-1-battle'))?.ticks>=48);
    await page.waitForTimeout(600);
    await tap('menu-key','resume');
    await el('shade').waitFor({state:'hidden'});
    assert(await el('hub').isHidden());
    await tap('menu-key','home','confirm');
    await camp(1);
    // Spoil only the final hash, then open the interrupted battle normally.
    const checkpoint=await page.evaluate(()=>{
      const key='cf-career-v1-1-battle', j=JSON.parse(localStorage.getItem(key));
      j.hash^=1;
      localStorage.setItem(key,JSON.stringify(j));
      localStorage.setItem('cf-intro','off');
      return j.checks.filter(([tick])=>tick<j.ticks).at(-1)[0];
    });
    await page.reload();
    await camp(1);
    await tap('advance','confirm');
    await el('squad').waitFor();
    assert.equal(await page.evaluate(()=>CFRun.route?.recovery?.tick),checkpoint);
    assert.deepEqual(await page.evaluate(()=>CFRun.current.mMission_Troops),saved.profile.current.mMission_Troops);
    await el('canvas').focus();
    await page.keyboard.press('Escape');
    await el('try-again').waitFor();
    assert.equal(await page.locator('#hub-body p').count(),0);
    assert.deepEqual(await page.locator('#hub-foot button').allTextContents(),['Повторить этап','К миссиям']);
    for (const id of ['try-again','report-home']) {
      await tap(id);
      assert.deepEqual(await page.locator('#hub-foot button').allTextContents(),['Да','Нет']);
      await tap('decline');
      assert.equal(await el('hub-title').innerText(),'Этап не пройден');
    }
    await tap('try-again','confirm');
    await page.waitForFunction(()=>['flight','brief'].includes(document.querySelector('#player').dataset.scene));
    await page.evaluate(()=>document.querySelector('#skip').click());
    await el('objectives').waitFor();
    await tap('advance');
    await page.waitForFunction(()=>CFPad.state?.enabled);
    assert.deepEqual(await page.evaluate(()=>CFRun.current.mMission_Troops),saved.profile.current.mMission_Troops);
    await el('canvas').focus();
    await page.keyboard.press('Escape');
    await el('try-again').waitFor();
    await tap('report-home','confirm');
    await el('mission-1').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS',engine,'last game, file export, import, sharing, skip, verified fallback and phase failure');
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
