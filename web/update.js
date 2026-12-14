// Only the player who pressed Update may be reloaded. An automatic install
// stays waiting until the old game is closed, as before.
(() => {
  'use strict';
  const {t}=CFPhone;
  const service=navigator.serviceWorker;
  const timeout=(task,ms=20000)=>{
    let timer;
    const limit=new Promise((_,reject)=>{ timer=setTimeout(()=>reject(Error('timeout')),ms); });
    return Promise.race([task,limit]).finally(()=>clearTimeout(timer));
  };
  async function until(worker,done) {
    let check;
    try {
      await timeout(new Promise((resolve,reject)=>{
        check=()=>{
          if (done()) resolve();
          else if (worker.state==='redundant') reject(Error('install'));
        };
        worker.addEventListener('statechange',check);
        service.addEventListener('controllerchange',check);
        check();
      }),45000);
    } finally {
      worker.removeEventListener('statechange',check);
      service.removeEventListener('controllerchange',check);
    }
  }
  async function verify(worker) {
    const channel=new MessageChannel();
    try {
      return await timeout(new Promise((resolve,reject)=>{
        channel.port1.onmessage=({data})=>data?.version ? resolve(data) : reject(Error('cache'));
        worker.postMessage('verify', [channel.port2]);
      }),35000);
    } finally { channel.port1.close(); }
  }
  let restoreLabel;
  globalThis.CFUpdate=async button=>{
    clearTimeout(restoreLabel);
    const live=()=>button.isConnected && button.closest('dialog')?.open;
    const name=t('Обновить игру','Update game');
    const changed=()=>t('Обновляем игру…','Updating game…');
    button.disabled=true;
    button.textContent=t('Проверяем…','Checking…');
    try {
      if (!navigator.onLine || !service) throw Error('unavailable');
      const registration=await timeout(service.getRegistration());
      if (!registration) throw Error('not installed');
      const current=service.controller;
      await timeout(registration.update());
      const next=registration.installing || registration.waiting;
      if (next) {
        button.textContent=changed();
        await until(next,()=>['installed','activating','activated'].includes(next.state));
        if (!live()) return;
        if (next.state==='installed') next.postMessage('apply');
        await until(next,()=>next.state==='activated' && service.controller===next);
      }
      const active=service.controller;
      if (!active) throw Error('no worker');
      const status=await verify(active);
      if (!live()) return;
      if (status.version!==document.documentElement.dataset.build || active!==current) {
        button.textContent=changed();
        CFRun.flush();
        CFRun.restart();
        return;
      }
      button.textContent=status.repaired?t('Файлы восстановлены','Files restored'):
        t('У вас последняя версия','You have the latest version');
    } catch {
      button.textContent=navigator.onLine ? t('Не удалось обновить. Повторить','Update failed. Retry') :
        t('Нет сети. Повторить','Offline. Retry');
    } finally {
      button.disabled=false;
      restoreLabel=setTimeout(()=>{if (!button.disabled) button.textContent=name;},5000);
    }
  };
})();
