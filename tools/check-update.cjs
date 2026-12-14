// Isolated release server. Only the test browser's cache and campaign change.
// node tools/check-update.cjs chromium|webkit /path/to/campaign.zip
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const path=require('node:path');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const [engine,zip]=process.argv.slice(2);
const dir=path.resolve(__dirname,'../web');
const current=readFileSync(path.join(dir,'index.html'),'utf8');
const build=current.match(/data-build="(\d+)"/)[1];
const release=String(Number(build)+1);
const next=current.replace('data-build="'+build+'"','data-build="'+release+'"');
const sha=value=>createHash('sha256').update(value).digest('base64');
const mime={js:'text/javascript',html:'text/html',css:'text/css',wasm:'application/wasm',png:'image/png',woff:'font/woff'};
let publishing=false,incomplete=false;
const server=createServer((request,response)=>{
  const name=new URL(request.url,'http://localhost').pathname.slice(1)||'index.html';
  if (!/^[\w./-]+$/.test(name) || name.includes('..')) return response.writeHead(400).end();
  try {
    let data=readFileSync(path.join(dir,name));
    if (publishing && name==='index.html') data=next;
    if (publishing && name==='sw.js')
      data=data.toString().replace("const version = '"+build+"'","const version = '"+release+"'").replace(sha(current),sha(next));
    if (incomplete && name==='panel.woff') return response.writeHead(503).end();
    response.writeHead(200,{'Content-Type':mime[name.split('.').pop()]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
  } catch {response.writeHead(404).end();}
});
(async()=>{
  const browser=await pw[engine].launch();
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const url='http://127.0.0.1:'+server.address().port+'/';
    const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
    page.setDefaultTimeout(16000);
    let loads=0;
    page.on('domcontentloaded',()=>loads++);
    page.on('pageerror',e=>console.error(e.message));
    const tap=id=>page.locator('#'+id).tap();
    const status=async text=>{
      await tap('update-game');
      await page.getByText(text,{exact:true}).waitFor();
      console.log(engine,text);
    };
    await page.goto(url);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.setInputFiles('#file',zip);
    await page.locator('#missions').waitFor();
    const profile=()=>page.evaluate(()=>localStorage.getItem('cf-career-v1-'+Module.gameId));
    const before=await profile();
    assert(before);
    await tap('menu-key');await tap('records');
    await status('У вас последняя версия');
    await page.evaluate(async()=>{
      const cache=await caches.open((await caches.keys())[0]);
      await cache.put('panel.woff',new Response('broken'));
    });
    await status('Файлы восстановлены');
    assert(await page.evaluate(async()=>(await (await caches.match('panel.woff')).blob()).size>2000));
    assert.equal(loads,1);
    publishing=incomplete=true;
    await status('Не удалось обновить. Повторить');
    assert.equal(loads,1);
    assert.equal(await profile(),before);
    assert(await page.evaluate(async()=>!!await caches.match('index.html')));
    incomplete=false;
    await tap('update-game');
    await page.waitForFunction(v=>document.documentElement.dataset.build===v,release);
    await page.locator('#missions').waitFor();
    assert.equal(loads,2);
    assert.equal(await profile(),before);
    assert.equal(await page.evaluate(async()=>(await caches.keys()).length),1);
    console.log('PASS',engine,'same release, repair, interrupted install, one reload, campaign preserved');
  } finally { await browser.close();server.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
