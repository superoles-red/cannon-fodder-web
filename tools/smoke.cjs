// Usage: node tools/smoke.cjs URL chromium|webkit|firefox desktop|touch [CF_ENG.DAT|--direct]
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

async function run() {
  const [url, engine = 'chromium', input = 'desktop', target] = process.argv.slice(2);
  const direct = target === '--direct';
  const dat = direct ? null : target;
  assert(url && ['desktop', 'touch'].includes(input), 'Specify a test URL and input type.');
  const base = new URL(url);
  assert(!base.hash, 'Pass the public URL as the argument. Use stdin for the private play link.');
  const secret = direct ? await privateKeyFromStdin() : '';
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
    const canvas = page.locator('#canvas');
    await page.waitForFunction(() => !!window.CFText);
    if (!direct) {
      await page.waitForFunction(() => !document.querySelector('#demo').disabled);
      await page.screenshot({path: path.join(output, 'launcher.png')});
    }
    await page.evaluate(() => {
      window.renderedLabels = new Set();
      const draw = CFText.draw;
      CFText.draw = function(label, ...rest) {
        renderedLabels.add(label);
        return draw.call(this, label, ...rest);
      };
    });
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
    async function point(fx, fy) {
      const box = await canvas.boundingBox();
      assert(box && box.width > 100 && box.height > 100);
      return { x: Math.round(box.x + box.width * fx), y: Math.round(box.y + box.height * fy) };
    }
    async function tap(fx, fy) {
      const {x,y} = await point(fx,fy);
      if (mobile) await page.touchscreen.tap(x,y);
      else {
        await page.mouse.move(x,y); await page.mouse.down();
        await page.waitForTimeout(100); await page.mouse.up();
      }
    }
    // Observe actual draw calls to distinguish the native briefing from the map.
    // Advance its screens using player input, without changing launch arguments.
    for (let i = 0; i < 35; i++) {
      if (await page.evaluate(() => renderedLabels.has('GO FOR IT'))) break;
      await tap(.56,.62);
      await page.waitForTimeout(400);
    }
    assert(await page.evaluate(() => renderedLabels.has('KILL ALL ENEMY')), 'Mission 1 objective did not render');
    assert(await page.evaluate(() => renderedLabels.has('GO FOR IT')), 'Briefing did not finish');
    await page.waitForTimeout(300);
    await canvas.screenshot({path: path.join(output,'briefing.png')});
    for (let i = 0; i < 15; i++) {
      await tap(.50,.95);
      await page.waitForTimeout(400);
      await page.locator('#menu-key').click();
      await page.waitForTimeout(180);
      if (await page.evaluate(() => renderedLabels.has('GAME PAUSED'))) break;
    }
    assert(await page.evaluate(() => renderedLabels.has('GAME PAUSED')), 'Did not reach and pause the playable mission');
    await canvas.screenshot({path: path.join(output,'pause.png')});
    await page.locator('#menu-key').click();
    await page.waitForTimeout(300);

    await page.evaluate(() => {
      const sdl = Module.SDL3;
      const forward = sdl.makePointerEventCStruct;
      window.nativeInput = [];
      sdl.makePointerEventCStruct = function(left, top, event) {
        if (event.pointerType === 'mouse') nativeInput.push([event.type, event.button, event.buttons]);
        return forward.call(this, left, top, event);
      };
    });
    await tap(.6,.55);
    await page.waitForTimeout(200);
    if (mobile) {
      await page.locator('#fire-toggle').tap();
      assert.equal(await page.locator('#fire-toggle').getAttribute('aria-pressed'),'true');
      if (engine === 'chromium') {
        const devtools = await context.newCDPSession(page);
        const first = {...await point(.73,.43), id:1}, second = {...await point(.63,.65), id:2};
        const touch = (type, touchPoints) => devtools.send('Input.dispatchTouchEvent', {type,touchPoints});
        await touch('touchStart',[first]);
        await page.waitForTimeout(220);
        await touch('touchStart',[first,second]);
        await page.waitForTimeout(120);
        await touch('touchEnd',[]);
        await devtools.detach();
      } else {
        await tap(.73,.43);
      }
    } else {
      const {x,y} = await point(.73,.43);
      await page.mouse.move(x,y); await page.mouse.down({button:'right'});
      await page.waitForTimeout(220); await page.mouse.up({button:'right'});
    }
    await page.waitForTimeout(350);
    const events = await page.evaluate(() => nativeInput);
    assert(events.some(e => e[1] === 0 && e[2] === 1), 'SDL did not receive move');
    assert(events.some(e => e[1] === 2 && e[2] === 2), 'SDL did not receive fire');
    assert(events.some(e => e[1] === 2 && e[2] === 0), 'SDL did not receive fire release');
    if (mobile && engine === 'chromium') assert(events.some(e => e[1] === 0 && e[2] === 3), 'SDL did not receive special weapon');
    const png = await canvas.screenshot({path: path.join(output,'mission.png')});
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
      await page.reload();
      await page.locator('#retail').waitFor({state:'visible'});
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
