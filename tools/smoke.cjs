// Usage: node tools/smoke.cjs URL chromium|webkit|firefox desktop|touch [CF_ENG.DAT|campaign.zip|--direct]
// For --direct, pipe the key, #play fragment, or complete play URL through stdin.
// Install playwright and its browser first, or set PLAYWRIGHT_MODULE to an installed copy.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const path = require('node:path');
const os = require('node:os');
const browsers = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function privateKeyFromStdin() {
  let value = '';
  for await (const chunk of process.stdin) value += chunk;
  const candidate = value.trim().split('#play=').at(-1);
  assert(/^[A-Za-z0-9_-]{43}$/.test(candidate), 'Expected a 32-byte private play key on stdin.');
  assert.equal(Buffer.from(candidate, 'base64url').byteLength, 32);
  return candidate;
}

async function checkRetailRuntime(page) {
  await page.waitForFunction(() => {
    try {
      return Module.FS.stat('/Data/Dos_CD/CF_ENG.DAT').size === 1204791 &&
             Module.FS.stat('/Campaigns/Cannon Fodder.ofc').size > 0;
    } catch { return false; }
  }, undefined, {timeout: 60000});
  const retail = await page.evaluate(async () => {
    const dir = '/Data/Dos_CD/CF_ENG.DAT';
    const game = Module.FS.readFile(dir);
    const digest = await crypto.subtle.digest('SHA-256', game);
    const camp = JSON.parse(Module.FS.readFile('/Campaigns/Cannon Fodder.ofc', {encoding:'utf8'}));
    return {
      hash: Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join(''),
      missions: camp.Missions.length,
      phases: camp.Missions.reduce((n,m) => n + m.Phases.length,0),
      selected: Module.arguments[Module.arguments.indexOf('--campaign') + 1]
    };
  });
  assert.deepEqual(retail, {
    hash:'737387eecaa297e2fb1838ef7a70d74e35be73251ef468b8121b47d29577c817',
    missions:24, phases:72, selected:'Cannon Fodder'
  });
}

// Split the first pair using the actual panel pixels. A close tap must not
// also select the other group when the buttons move back into position.
async function checkSquads(page,output) {
  const active = (index,groups) => page.waitForFunction(([i,n]) => {
    const s=CFPad.state;
    return s?.ready && s.enabled && s.team===i && s.counts.filter(Boolean).length===n;
  },[index,groups],{timeout:7000});
  await active(0,1);
  const leader=await page.evaluate(()=>{
    const s=CFPad.state;
    return [s.x+s.cameraX,s.y+s.cameraY];
  });
  await page.locator('#squad').tap();
  await page.waitForTimeout(250);
  const box=await page.locator('#roster').boundingBox();
  for(const y of [51,6]) {
    await page.touchscreen.tap(box.x+box.width/2,box.y+box.width*y/48);
    await page.waitForTimeout(170);
  }
  await active(1,2);
  await page.locator('#roster-1').waitFor();
  await page.screenshot({path:path.join(output,'two-squads.png')});
  await page.locator('#drawer-close').tap();
  await page.waitForTimeout(200);
  await active(1,2);
  await page.locator('#groups button[data-team="0"]').tap();
  await active(0,2);
  await page.locator('#groups button[data-team="1"]').tap();
  await active(1,2);
  await page.waitForTimeout(340);
  const [x,y]=await page.evaluate(([lx,ly])=>{
    const {l,t,scale,cameraX,cameraY}=CFPad.view;
    return [l+(lx-cameraX)*scale,t+(ly-cameraY)*scale];
  },leader);
  await page.touchscreen.tap(x,y+3);
  await active(0,1);
  assert.deepEqual(await page.evaluate(()=>CFPad.state.counts),[2,0,0]);
}

async function run() {
  const [url, engine = 'chromium', input = 'desktop', target] = process.argv.slice(2);
  const direct = target === '--direct';
  const dat = direct ? null : target;
  assert(url && ['desktop', 'touch'].includes(input), 'Specify a test URL and input type.');
  const base = new URL(url);
  assert(!base.hash, 'Pass the public URL as the argument. Use stdin for the private play link.');
  const secret = direct ? await privateKeyFromStdin() : '';
  const sequel = dat && /2[.]zip$/i.test(dat);
  const mobile = input === 'touch';
  const output = await fs.mkdtemp(path.join(os.tmpdir(), 'cannon-fodder-smoke-'));
  const browser = await browsers[engine].launch();
  try {
    const options = mobile ? {
      ...browsers.devices[engine === 'webkit' ? 'iPhone 13' : 'Pixel 7'],
      viewport: { width: 844, height: 390 }, deviceScaleFactor: 1
    } : { viewport: { width: 900, height: 660 } };
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const errors = [];
    let pickerCount = 0;
    let sentSecret = false;
    let downloads = 0;
    const packageName = direct ? createHash('sha256').update(Buffer.from(secret,'base64url'))
      .digest('hex').slice(0,32) + '.bin' : null;
    const isCampaignPackage = address => address.origin === base.origin &&
      address.pathname.endsWith('/campaigns/' + packageName);
    page.on('filechooser', () => { pickerCount++; });
    page.on('pageerror', err => errors.push(direct ? err.name : err.message));
    page.on('response', res => {
      const address = new URL(res.url());
      if (direct && isCampaignPackage(address) && res.ok()) downloads++;
      if (res.status() >= 400) errors.push(res.status() + ' ' + address.pathname);
    });
    if (direct) {
      page.on('request', req => {
        if (req.url().includes(secret) || (req.postData() || '').includes(secret) ||
            Object.values(req.headers()).some(h => h.includes(secret))) sentSecret = true;
      });
    }
    await page.goto(direct ? base.href + '#play=' + secret : base.href);
    await page.waitForFunction(() => !!window.CFText);
    if (!direct) {
      await page.waitForFunction(() => !document.querySelector('#demo').disabled);
      await page.screenshot({path: path.join(output, 'launcher.png')});
    }
    if (dat) {
      await page.locator('#file').setInputFiles({name:'invalid.dat', mimeType:'application/octet-stream', buffer:Buffer.from([1])});
      await page.waitForFunction(() => document.querySelector('#status').textContent.includes('CF_ENG.DAT'));
      assert(await page.locator('#launcher').isVisible());
      await page.locator('#file').setInputFiles(dat);
    } else if (!direct) {
      await page.locator('#demo').click();
    }
    await page.waitForFunction(() => !!window.Module?.SDL3?.makePointerEventCStruct, undefined, {timeout:60000});
    if (direct) {
      // No clicks or data imports have been performed in this fresh context.
      assert(await page.locator('#player').isVisible(), 'Private link did not enter the game');
      assert(await page.locator('#launcher').isHidden(), 'Private link stopped at the launcher');
      await checkRetailRuntime(page);
      assert.equal(downloads, 1, 'A clean browser must fetch the retail package from this site');
      assert.equal(pickerCount, 0, 'The direct launch opened a file picker');
    }
    if (dat && mobile) {
      await page.locator('#hill').tap();
      await page.waitForTimeout(220);
      assert(await page.locator('#missions').isVisible() && !await page.locator('#hub').isVisible());
      for (const id of ['menu-key','back','return-game','menu-key','records'])
        await page.locator('#'+id).tap();
      assert(await page.locator('#update-game').isVisible());
      assert.equal(await page.locator('#zoom,#areas').count(),0);
      assert.equal(await page.locator('#sound').getAttribute('type'),'range');
      assert.equal(await page.locator('#new-campaign').innerText(),'Сбросить прогресс');
      await page.locator('#new-campaign').tap();
      assert.equal(await page.locator('#confirm.reset-next').innerText(),'Сбросить');
      await page.waitForTimeout(310);
      await page.locator('#confirm').tap();
      assert(await page.locator('#confirm').isDisabled(),'Second reset step accepts an accidental double tap');
      assert.equal(await page.locator('#confirm.danger').innerText(),'Сбросить прогресс');
      for (const id of ['hub-back','hub-back','menu-close','advance','hub-back','missions'])
        await page.locator('#'+id).tap();
      assert.equal(await page.locator('#hub-body .entry').count(),24);
      assert.equal(await page.locator('#hub-body .entry:not(:disabled)').count(),1);
      await page.locator('#hub-back').tap();
      for (const [width,height] of [[390,844],[844,390]]) {
        await page.setViewportSize({width,height});
        await page.locator('#advance').tap();
        await page.locator('#confirm').waitFor();
        await page.locator('#hub-back').tap();
      }
      await page.locator('#personnel').tap();
      assert.equal(await page.locator('#hub-body article').count(),2);
      const first=page.locator('#hub-body .soldier').first();
      assert.equal(await first.getAttribute('aria-expanded'),'false');
      await first.tap();
      assert(await page.locator('#hub-body .service-info').first().isVisible());
      await page.locator('#hub-back').tap();
      assert(await page.locator('#save-game').isHidden());
    }
    // Advance the real camp and intro through their phone controls.
    // The demo starts without the same recruitment sequence as retail.
    for (let i = 0; i < 90; i++) {
      if (await page.locator('#objectives').isVisible()) break;
      await page.evaluate(() => {
        const id = document.querySelector('#player').dataset.scene;
        if (id === 'camp') (document.querySelector('#confirm') || document.querySelector('#advance')).click();
        if (id === 'flight' || id === 'intro') document.querySelector('#skip').click();
      });
      await page.waitForTimeout(300);
    }
    await page.locator('#objectives').waitFor({state:'visible',timeout:3000});
    assert(await page.locator('#objectives p').count() > 0, 'Briefing without objectives');
    await page.screenshot({path: path.join(output,'briefing.png')});
    if (mobile) await page.locator('#advance').tap();
    else await page.locator('#advance').click();
    await page.waitForFunction(() => !!CFPad.state?.enabled, undefined, {timeout:5000});
    if (dat || direct) {
      const id = sequel ? 2 : 1;
      const data = await page.evaluate(() => {
        const name = Module.arguments[Module.arguments.indexOf('--campaign') + 1];
        const missions = JSON.parse(Module.FS.readFile('/Campaigns/' + name + '.ofc', {encoding:'utf8'})).Missions;
        const labels = missions.flatMap(m => [m.Name,...m.Phases.flatMap(p => [p.Name,...p.Objectives])]);
        return [Module.gameId, missions.length, missions.flatMap(m => m.Phases).length,
          [...new Set(labels.filter(label => CFText.translate(label) == null))]];
      });
      assert.deepEqual(data,[id,24,72,[]]);
    }
    if (mobile && dat) await checkSquads(page,output);
    if (mobile && (dat || direct)) {
      const mapButton=page.locator('#map:enabled');
      await mapButton.waitFor();
      const map=await mapButton.boundingBox();
      await page.touchscreen.tap(map.x+map.width+4,map.y+map.height/2);
      await page.locator('#plan').waitFor();
      assert(await page.locator('#orders p').count() > 0, 'Missing objectives on map');
      await page.locator('#close-map').tap();
      await page.locator('#squad').waitFor();
    }
    await page.locator('#menu-key').click();
    await page.locator('#resume').waitFor({state:'visible',timeout:5000});
    await page.screenshot({path:path.join(output,'pause.png')});
    assert(await page.locator('#back').isHidden());
    if (dat) {
      for (const id of ['retry','home']) {
        await page.locator('#'+id).click();
        assert.deepEqual(await page.locator('#hub-foot button').allTextContents(),['Нет','Да']);
        await page.locator('#decline').click();
        assert(await page.locator('#shade').isVisible());
      }
    }
    await page.locator('#game-options').click();
    await page.locator('#language button[value=en]').click();
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    await page.locator('#language button[value=ru]').click();
    await page.locator('#settings-done').click();
    await page.locator('#resume').click();
    await page.locator('#shade').waitFor({state:'hidden',timeout:5000});
    assert(await page.locator('#hub').isHidden());
    await page.waitForTimeout(350);
    const png = await page.screenshot({path:path.join(output,'mission.png')});
    if (mobile) {
      await page.locator('#squad').tap();
      await page.waitForTimeout(180);
      assert(await page.locator('#drawer').isVisible(), 'squad panel did not open');
      await page.screenshot({path:path.join(output,'roster.png')});
      await page.locator('#squad-help').tap();
      await page.locator('#hub.squad-tips').waitFor();
      assert.equal(await page.locator('#hub-body strong').count(),3);
      await page.locator('#hub-back').tap();
      await page.waitForFunction(()=>!document.querySelector('#hub').open && !document.querySelector('#drawer').hidden);
      await page.locator('#squad').tap();
      assert(await page.locator('#drawer').isHidden(), 'squad panel did not close');
      await page.evaluate(() => {
        window.samples = [];
        const poll = CFPad.poll;
        CFPad.poll = ready => {
          const p = poll(ready);
          if (p >= 0) samples.push([p >> 20, p & 1023, (p >> 10) & 1023]);
          return p;
        };
      });
      await page.touchscreen.tap(400,230);
      await page.waitForTimeout(230);
      assert(await page.evaluate(() => samples.some(s => s[0] === 1)), 'tap');
      await page.evaluate(() => { samples.length = 0; });
      if (engine === 'chromium') {
        const cdp = await context.newCDPSession(page);
        const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', {
          type, touchPoints: x ? [{x, y:158}] : []
        });
        await touch('touchStart',385);
        await touch('touchMove',490);
        await touch('touchEnd');
        await page.waitForTimeout(220);
        assert(await page.evaluate(() => !samples.some(s => s[0])), 'quick swipe fired an order');
        await touch('touchStart',385);
        await page.waitForTimeout(330);
        await touch('touchMove',480);
        await page.waitForTimeout(220);
        await touch('touchEnd');
        await page.waitForTimeout(200);
        const box = await page.locator('#squad').boundingBox();
        for (const [type,dy] of [['touchStart',0],['touchMove',-48],['touchEnd',null]]) {
          await cdp.send('Input.dispatchTouchEvent', {
            type, touchPoints: dy === null ? [] : [{x:box.x+35,y:box.y+22+dy}]
          });
        }
        await page.locator('#drawer-close').tap({timeout:2000});
        await cdp.detach();
        const samples = await page.evaluate(() => window.samples);
        assert(samples.some(s => s[0] === 2) && !samples.some(s => s[0] === 1), 'hold fired a move');
        assert(new Set(samples.filter(s => s[0] === 2).map(s => s[1])).size > 1, 'aim did not move');
        assert.equal(samples.at(-1)[0],0,'stuck shooting');
      }
      await page.touchscreen.tap(455,212);
      await page.touchscreen.tap(455,212);
      await page.waitForTimeout(350);
      assert.equal(await page.evaluate(() => visualViewport.scale),1, 'browser double tap zoomed');
      assert.equal(await page.evaluate(() => getSelection().toString()),'');
      await page.setViewportSize({width:390,height:844});
      await page.waitForTimeout(250);
      await page.screenshot({path:path.join(output,'portrait.png')});
    } else {
      await page.mouse.move(450,315);
      await page.mouse.down({button:'right'});
      await page.waitForTimeout(220);
      await page.mouse.up({button:'right'});
    }
    const colors = await page.evaluate(async encoded => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + encoded;
      await img.decode();
      const thumbnail = document.createElement('canvas');
      thumbnail.width = 80; thumbnail.height = 50;
      const ctx = thumbnail.getContext('2d');
      ctx.drawImage(img,0,0,80,50);
      const pixels = ctx.getImageData(0,0,80,50).data;
      return new Set(new Uint32Array(pixels.buffer)).size;
    },png.toString('base64'));
    assert(colors > 32, 'Mission screenshot is blank or lacks game graphics (' + colors + ' colors)');
    if (dat) {
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      // WebKit's automation offline switch blocks even service worker
      // navigations. Exercise its cache and controlled reload here and
      // separately test cold starts with the HTTP server shut down.
      assert(await page.evaluate(async () => !!navigator.serviceWorker.controller &&
        !!await caches.match(new URL('./engine/OpenFodder.wasm?v='+document.documentElement.dataset.build, location.href))));
      if (engine !== 'webkit') await context.setOffline(true);
      await page.reload();
      await page.waitForFunction(() => !!window.Module?.SDL3?.makePointerEventCStruct, undefined, {timeout:15000});
      assert.equal(await page.evaluate(() => Module.gameId),sequel ? 2 : 1);
      if (mobile) {
        await page.locator('#missions').waitFor();
        assert(await page.evaluate(() => CFRun.resume), 'Missing mid-battle journal');
        await page.locator('#advance').tap();
        await page.locator('#confirm').tap();
        await page.locator('#squad').waitFor({timeout:10000});
        assert(await page.evaluate(() => !CFRun.resume && !!CFPad.state?.enabled), 'Failed to resume battle');
        await page.locator('#menu-key').tap();
        await page.locator('#home').tap();
        await page.locator('#confirm').tap();
        await page.locator('#missions').waitFor();
        // Keep a live battle pending while testing a different mission. Both
        // the roster and the battle must stay intact, even after a reload.
        const campaign = () => page.evaluate(() => {
          const key = 'cf-career-v1-' + Module.gameId;
          return [localStorage.getItem(key),localStorage.getItem(key+'-battle')];
        });
        const before = await campaign();
        assert(before[0] && before[1]);
        assert(await page.evaluate(async () => {
          const text = await CFRun.backup().text();
          const backup = CFRun.parse(text);
          if (backup.battle.ticks < 1) return false;
          backup.profile.part = 3 - Module.gameId;
          try { CFRun.parse(JSON.stringify(backup)); } catch { return true; }
          return false;
        }), 'Invalid backup handling');
        for (const id of ['menu-key','game-options','test-mode','settings-done','menu-close','missions'])
          await page.locator('#'+id).tap();
        assert.equal(await page.locator('#hub-body .entry:not(:disabled)').count(),24);
        await page.locator('#mission-24').tap();
        await page.locator('#phase-6').tap();
        await page.locator('#squad').waitFor();
        assert.deepEqual(await page.evaluate(() => [CFRun.mode,CFRun.route.number,CFRun.route.step]),['practice',24,6]);
        assert.deepEqual(await campaign(),before);
        await page.reload();
        await page.locator('#missions').waitFor();
        assert(await page.evaluate(() => CFRun.mode==='story' && CFRun.resume));
        assert.deepEqual(await campaign(),before);
      }
      if (engine !== 'webkit') await context.setOffline(false);
    }
    if (direct) {
      // Routing disables Playwright's HTTP cache. Block the file to prove the
      // second launch actually recovers from the browser's local game store.
      let reloadDownloads = 0;
      await page.route(isCampaignPackage, route => {
        reloadDownloads++;
        return route.abort('internetdisconnected');
      });
      await page.reload();
      await page.waitForFunction(() => !!window.Module?.SDL3?.makePointerEventCStruct, undefined, {timeout:60000});
      await checkRetailRuntime(page);
      assert.equal(reloadDownloads, 0, 'The repeat launch requested the encrypted data again');
      assert.equal(pickerCount, 0, 'Reload opened a file picker');
      assert.equal(sentSecret,false, 'The private key appeared in a network request');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS', engine, browser.version(), input, direct ? 'direct retail' : dat ? 'retail' : 'demo', colors, 'sampled colors', output);
  } catch (err) {
    console.error('Screenshot directory:',output);
    if (direct) {
      // Playwright's navigation errors can include the entire URL.
      throw new Error(String(err.message).replaceAll(secret, '[redacted]'));
    }
    throw err;
  } finally {
    await browser.close();
  }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
