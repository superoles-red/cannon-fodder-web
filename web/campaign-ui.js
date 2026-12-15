(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const t = CFPhone.t, run = CFRun;
  const title = key => CFText.language==='ru' ? CFText.translate(key) || key : key;
  const hub=el('hub'), body=el('hub-body'), tabs=el('hub-tabs'), footer=el('hub-foot');
  const number = n => String(n).padStart(2,'0');
  const label = (m,p) => t('Миссия ','Mission ')+m+' · '+t('Этап ','Phase ')+p+'/'+run.missions[m-1].Phases.length;
  let back, downloadURL;
  const node = (tag,text,cls) => {
    const n=document.createElement(tag);
    if (text!==undefined) n.textContent=text;
    if (cls) n.className=cls;
    return n;
  };
  function action(parent,id,name,fn,cls) {
    const b=node('button',name,cls);
    if (id) b.id=id;
    b.onclick=fn;
    parent.append(b);
    return b;
  }
  function cleanDownload() {
    if (downloadURL) {
      const old = downloadURL;
      downloadURL = null;
      setTimeout(()=>URL.revokeObjectURL(old),60000);
    }
  }
  hub.addEventListener('close',cleanDownload);
  function view(name,goBack=()=>hub.close(),type='') {
    cleanDownload();
    back=goBack;
    el('hub-back').hidden=!back;
    el('hub-title').textContent=name;
    body.replaceChildren();
    tabs.replaceChildren();
    footer.replaceChildren();
    hub.className='frame '+type;
    if (!hub.open) hub.showModal();
    body.scrollTop=0;
  }
  function confirm(name,message,yes,goBack) {
    view(name,goBack,'compact');
    body.append(node('p',message));
    action(footer,'confirm',name,()=>{try {yes();} catch(e){error(e.message);}},'primary');
  }
  function ask(name,message,yes,no=()=>hub.close()) {
    view(name,no,'compact choice');
    el('hub-back').hidden=true;
    body.append(node('p',message));
    action(footer,'confirm',t('Да','Yes'),()=>{try {yes();} catch(e){error(e.message);}},'primary');
    const decline=action(footer,'decline',t('Нет','No'),no);
    decline.focus({preventScroll:true});
  }
  function error(text) {
    let p=el('hub-error');
    if (!p) {p=node('p',undefined,'warning');p.id='hub-error';body.prepend(p);}
    p.textContent=text;
    body.scrollTop=0;
  }
  hub.oncancel = e=>{e.preventDefault();back?.();};
  el('hub-back').onclick=()=>back?.();
  function camp(m,p) {
    if (run.route?.list) {
      run.route.list=false;
      setTimeout(missions,40);
    }
    const replay=run.mode==='replay';
    const finished=!replay && run.data.complete;
    const advance=el('advance');
    advance.textContent=finished ? t('Выбрать миссию','Choose mission') :
      replay ? t('Переиграть','Replay') : run.resume ? t('Продолжить бой','Resume battle') :
      run.data.started ? t('Продолжить','Continue') : t('В бой','Play');
    advance.setAttribute('aria-label',advance.textContent+' · '+(finished ?
      t('Кампания завершена','Campaign complete') : label(m,p)));
    el('missions').hidden=replay;
    el('personnel').hidden=replay;
    el('camp-actions').hidden=replay;
    el('missions').textContent=run.test ? t('Все этапы','All phases') : t('Миссии','Missions');
  }
  function menu(inBattle) {
    const story=run.mode==='story', inCamp=el('player').dataset.scene==='camp';
    el('home').hidden=!inBattle && (story || !inCamp);
    el('retry').hidden=!inBattle;
    el('records').hidden=!inCamp || !story;
    el('home').textContent = story ? t('В лагерь','Back to camp') : t('К миссиям','Missions');
  }
  const exit = (toList=false) => {
    run.flush();
    run.restart({mode:'story',list:toList});
  };
  el('home').onclick=()=>{
    const separate=run.mode!=='story';
    ask(el('home').textContent,separate
      ? t('Закончить бой и вернуться к миссиям?','End this battle and return to missions?')
      : t('Выйти из боя? Его можно будет продолжить.','Leave the battle? You can resume it later.'),
      ()=>exit(separate));
  };
  el('retry').onclick=()=>ask(t('Повторить этап','Retry phase'),
    t('Начать этап заново? Текущий бой будет потерян.','Restart this phase? The current battle will be lost.'),()=>run.retry());
  const restartMission = goBack=>confirm(t('Начать миссию заново','Restart mission'),
    t('Вернётся состав на начало миссии. Результаты её этапов будут отменены.',
      'Restore the original squad and undo progress in this mission.'),()=>run.retry(true),goBack);
  function resetCampaign() {
    const part=CFPackages[Module.gameId].name;
    confirm(t('Сбросить прогресс','Reset progress'),part+' · '+t(
      'Начать с первой миссии? Текущий отряд и история прохождения будут потеряны.',
      'Start at mission one? Your current squad and campaign history will be lost.'),()=>{
      confirm(t('Сбросить прогресс','Reset progress'),t('Стереть прохождение ','Erase your progress in ')+part+
        t('? Отменить это действие нельзя.','? This cannot be undone.'),()=>run.reset(),records);
      // A double tap on the previous step must never erase a campaign.
      const final=el('confirm');
      final.disabled=true;
      final.classList.add('danger');
      setTimeout(()=>{final.disabled=false;},850);
    },records);
    el('confirm').textContent=t('Сбросить','Reset');
    el('confirm').classList.add('reset-next');
    saveButton('save-first',resetCampaign);
  }
  const test=el('test-mode');
  try {test.checked=localStorage.getItem('cf-test-mode')==='on';} catch {}
  test.onchange=()=>{
    run.testMode(test.checked);
    el('missions').textContent=test.checked?t('Все этапы','All phases'):t('Миссии','Missions');
  };
  addEventListener('cf-language',()=>{
    if (window.Module?.gameId && !el('shade').hidden) menu(!!CFPad.state);
  });
  function practice(n) {
    const item=run.missions[n-1];
    view(number(n)+' · '+title(item.Name),missions,'directory');
    tabs.append(node('small',t('Проверка без записи в кампанию','Practice without campaign progress')));
    item.Phases.forEach((stage,i)=>{
      const b=action(body,'phase-'+(i+1),'',()=>run.restart({mode:'practice',number:n,step:i+1}),'entry');
      b.append(node('b',number(i+1)),node('strong',title(stage.Name)),node('small',stage.Objectives.map(title).join(' · ')));
    });
  }
  function missions() {
    const data=run.data, at=data.current.mMissionNumber, step=data.current.mMission_Phase;
    view(run.test?t('Выбор этапа','Choose phase'):t('Миссии','Missions'),()=>hub.close(),'directory');
    tabs.append(node('small',run.test?t('Режим тестирования · Кампания не изменится','Test mode · Campaign unchanged') :
      t('Пройдено ','Completed ')+(data.complete?24:at-1)+' / 24'));
    run.missions.forEach((item,i)=>{
      const n=i+1, active=n===at&&!data.complete, replay=!!data.archive[n]&&(n<at||data.complete);
      const b=action(body,'mission-'+n,'',()=>{
        if (run.test) return practice(n);
        if (active) {hub.close();el('advance').click();return;}
        confirm(t('Переиграть','Replay'),t('Вернётся отряд начала этой миссии. Основное прохождение останется на месте.',
          'Replay with the original squad. Your campaign will stay where you left it.'),
          ()=>run.restart({mode:'replay',number:n,auto:true}),missions);
      },'entry');
      b.disabled=!run.test&&!active&&!replay;
      if (active) b.setAttribute('aria-current','step');
      const status=run.test ? t('Этапов ','Phases ')+item.Phases.length :
        active ? (data.started?t('Продолжить','Continue'):t('Начать','Start'))+
          (item.Phases.length>1?t(' · Этап ',' · Phase ')+step+'/'+item.Phases.length:'') :
        replay ? t('Пройдена · Повтор','Complete · Replay') :
        n<at ? t('Нет исходного состава','No initial squad on record') : t('Закрыта','Locked');
      b.append(node('b',number(n)),node('strong',title(item.Name)));
      if (b.disabled) b.setAttribute('aria-label',number(n)+' '+title(item.Name)+'. '+status);
      else b.append(node('small',status));
    });
    if (!run.test && !data.complete && step>1 && data.archive[at])
      action(footer,'retry-mission',t('Начать миссию заново','Restart mission'),()=>restartMission(missions));
    if (!run.test && at>2) requestAnimationFrame(()=>el('mission-'+at)?.scrollIntoView({block:'center'}));
  }
  // The roster can open while the recruitment palette is still fading in.
  function insignia() {
    for (const icon of body.querySelectorAll('canvas[data-rank]')) {
      const badge=run.badges[icon.dataset.rank];
      if (badge) icon.getContext('2d').drawImage(badge,0,0);
    }
  }
  function soldiers(dead=false) {
    const save=run.current;
    view(t('Отряд','Squad'),()=>hub.close(),'personnel');
    const live=run.alive(save), lost=save.mHeroes||[];
    action(tabs,'survivors',t('В строю · ','Active · ')+live.length,()=>soldiers()).setAttribute('aria-pressed',String(!dead));
    action(tabs,'memorial',t('Память · ','Fallen · ')+lost.length,()=>soldiers(true)).setAttribute('aria-pressed',String(dead));
    if (dead&&!lost.length) body.append(node('p',t('Все бойцы живы.','No soldiers lost.')));
    const rows=dead?[...lost].reverse():live;
    if (rows.length) {
      const heading=node('div',undefined,'roll-head');
      heading.append(node('span',t('Боец','Soldier')),node('span',t('Счёт','Kills')));
      body.append(heading);
    }
    for(const person of rows) {
      const id=person.mRecruitID, record=run.data.record[id], rank=person.mRank;
      const card=node('article'), name=run.names[id], kills=person.mNumberOfKills??person.mKills;
      const details=node('div',undefined,'service-info');
      details.hidden=true;
      details.id='service-'+id;
      const row=action(card,null,'',()=>{
        details.hidden=!details.hidden;
        row.setAttribute('aria-expanded',String(!details.hidden));
        if (!details.hidden) card.scrollIntoView({block:'nearest'});
      },'soldier');
      row.setAttribute('aria-expanded','false');
      row.setAttribute('aria-controls',details.id);
      row.setAttribute('aria-label',name+', '+t('звание ','rank ')+(rank+1)+', '+t('личный счёт ','kills ')+kills);
      const icon=node('canvas');
      icon.width=icon.height=12;
      icon.dataset.rank=String(rank);
      row.append(icon,node('strong',name),node('b',String(kills)));
      details.append(node('span',t('Звание ','Rank ')+(rank+1)),node('span',t('Миссии ','Missions ')+(record?.missions||0)),
        node('span',t('Этапы ','Phases ')+(record?.phases||0)));
      if (dead && record?.died) details.append(node('span',t('Погиб в миссии ','Fell in mission ')+record.died));
      card.append(details);
      body.append(card);
    }
    insignia();
    footer.append(node('span',t('Резерв ','Reserve ')+save.mRecruits_Available_Count));
  }
  function result(status,report) {
    CFPhone.leave();
    el('menu-key').hidden=true;
    const story=run.mode==='story';
    const stage=status>0 ? report.end : run.current;
    const n=stage?.mMissionNumber||run.route?.number;
    const p=stage?.mMission_Phase||run.route?.step;
    const name=status===-1 ? t('Бой не восстановлен','Could not resume battle') :
      status===0?t('Этап не пройден','Phase failed'):
      status===1?t('Этап пройден','Phase complete'):
      status===2?t('Миссия выполнена','Mission complete'):t('Кампания завершена','Campaign complete');
    const reopen=()=>result(status,report);
    view(name,null,'compact report');
    const mode=story?'':run.mode==='practice'?t('Тест · ','Test · '):t('Повтор · ','Replay · ');
    tabs.append(node('small',mode+label(n,p)));
    body.append(node('h2',title(run.missions[n-1].Phases[p-1].Name)));
    if (status===-1 && story) saveButton('save-first',reopen);
    if (status>0) {
      const troops=run.alive(report.end), fallen=(report.end.mHeroes||[]).slice(report.entry?.mHeroes?.length||0);
      if(fallen.length) body.append(node('p',t('Погибли · ','Fallen · ')+fallen.map(v=>run.names[v.mRecruitID]).join(', ')));
      if(report.finalPhase && report.entry) {
        const promoted=troops.filter(v=>v.mRank>(run.alive(report.entry).find(s=>s.mRecruitID===v.mRecruitID)?.mRank??v.mRank));
        if(promoted.length) body.append(node('p',t('Повышены · ','Promoted · ')+promoted.map(v=>run.names[v.mRecruitID]).join(', ')));
      }
      const toCamp=!report.next;
      const question=toCamp ? t('Вернуться в лагерь?','Return to camp?') :
        status===1 ? t('Перейти к следующему этапу?','Continue to the next phase?') :
        t('Перейти к следующей миссии?','Continue to the next mission?');
      action(footer,'next-stage',t('Продолжить','Continue'),()=>ask(name,question,()=>{
        if (toCamp) return exit();
        hub.close();
        run.advance();
      },reopen),'primary');
    }
    const retry=t('Повторить этап','Retry phase');
    const repeatWin=story && status>0;
    const prompt=repeatWin ? t('Сыграть ещё раз с прежним отрядом? Победа останется в силе.',
      'Play again with the original squad? Your victory will stand.') :
      status===-1 ? t('Начать этап заново? Запись боя будет удалена.','Restart this phase? The battle recording will be deleted.') :
      t('Начать этап с прежним отрядом?','Restart with the original squad?');
    action(footer,'try-again',retry,()=>ask(retry,prompt,()=>{
      if (repeatWin) return run.replayPhase(report.entry);
      run.retry();
    },reopen),status<=0?'primary':'');
    const list=t('К миссиям','Missions');
    action(footer,'report-home',list,()=>ask(name,t('Вернуться к списку миссий?','Return to the mission list?'),
      ()=>exit(true),reopen));
  }
  const replacement=legacy=>t('Текущее прохождение этой части будет заменено. Другие части и исходные записи сохранятся.',
    'Replace this campaign only. Other games and original saves stay intact.') +
    (legacy?t(' В старом файле нет составов прошлых миссий. Статистика этапов начнётся с этой записи.',
      ' Older files lack past mission squads. Phase statistics begin with this save.'):'');
  function squadHelp(close) {
    view(t('Отряды','Squads'),close,'compact squad-tips');
    const tips=[
      [t('Разделить','Split'),t('Отметьте имена и нажмите эмблему над ними. Оставьте в отряде хотя бы одного бойца.',
        'Tap names, then the emblem above them. Leave at least one soldier in the original squad.')],
      [t('Выбрать','Select'),t('Нажмите эмблему нужного отряда. Всего их может быть три.',
        'Tap an emblem to select a squad. You can have up to three.')],
      [t('Объединить','Regroup'),t('На поле коснитесь бойца другого отряда. Дождитесь, пока группы встретятся.',
        'Tap a soldier from another squad on the field and let the groups meet.')]
    ];
    for (const [name,text] of tips) {
      const item=node('p');
      item.append(node('strong',name),document.createTextNode(text));
      body.append(item);
    }
  }
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
  const android=/Android/.test(navigator.userAgent) || navigator.userAgentData?.platform==='Android';
  // iOS Files may grey out backups with an extension it doesn't know.
  // The import handler validates both the contents and the selected part.
  if (apple) el('load-backup').removeAttribute('accept');
  function downloadLink(file,id,label) {
    const link=node('a',label,'file-link');
    link.href=downloadURL=URL.createObjectURL(file);
    link.download=file.name;
    link.id=id;
    body.append(link);
    return link;
  }
  function saveButton(id,returnTo) {
    action(body,id,t('Сохранить прогресс','Save progress'),e=>saveProgress(e.currentTarget,returnTo));
  }
  async function saveProgress(source,returnTo) {
    const file=run.backup();
    const picker=typeof window.showSaveFilePicker==='function';
    let shareFile;
    if (!picker && (apple || android || navigator.maxTouchPoints)) {
      // Some share sheets reject JSON. Plain text carries the identical
      // bytes and goes through the same validated restore path.
      for (const f of [file,new File([file],file.name.replace(/\.json$/,'.txt'),{type:'text/plain'})]) {
        if (CFShare.supports(f)) {shareFile=f;break;}
      }
    }
    if (picker) {
      try {
        const handle=await window.showSaveFilePicker({suggestedName:file.name,
          types:[{description:'Cannon Fodder',accept:{'application/json':['.json']}}]});
        const stream=await handle.createWritable();
        await stream.write(file);
        await stream.close();
        if (source.isConnected) source.textContent=t('Прогресс сохранён','Progress saved');
        return;
      } catch (e) { if (e.name==='AbortError' || !source.isConnected) return; }
    }
    view(t('Сохранить прогресс','Save progress'),returnTo,'compact files-view');
    const note=node('p',apple && shareFile ?
      t('Выберите «Сохранить в Файлы» и укажите папку.','Choose Save to Files and select a folder.') :
      t('Сохраните файл. Обычно он попадает в «Загрузки».','Save the file. Look in Downloads for your copy.'));
    body.append(note);
    const direct=downloadLink(file,'download-backup',t('Скачать файл','Download file'));
    body.append(node('small',t('Для переноса откройте ту же часть игры на другом устройстве и выберите «Файлы» → «Восстановить прогресс».',
      'On your other device, open the same game and choose Files → Restore progress.')));
    if (shareFile) {
      try { await CFShare.send(shareFile); }
      catch { note.textContent=t('Нажмите «Скачать файл» и откройте «Загрузки».','Tap Download file and open Downloads.'); }
    } else if (!picker) direct.click();
  }
  function shareBuild() {
    view(t('Поделиться','Share'),records,'compact files-view');
    const part=Module.gameId, file=CFShare.zip(part);
    const status=node('p','');
    status.setAttribute('role','status');
    action(body,'share-link',t('Отправить ссылку','Share link'),async()=>{
      try { status.textContent=await CFShare.link(part); }
      catch { status.textContent=CFShare.url; }
    });
    if (file) {
      body.append(node('h2',file.name));
      if (CFShare.supports(file)) action(body,'share-zip',t('Поделиться ZIP','Share ZIP'),async()=>{
        try { await CFShare.send(file); }
        catch { status.textContent=t('Скачайте ZIP и отправьте его из загрузок.','Download the ZIP and share it from Downloads.'); }
      });
      downloadLink(file,'download-zip',t('Скачать ZIP','Download ZIP'));
    }
    body.append(node('small',file?t('Отправьте ссылку и ZIP отдельно. Прогресс останется у вас.',
      'Send the link and ZIP separately. Your progress stays on this device.'):
      t('Ссылка открывает оболочку без файлов игры.','This link opens the launcher without game files.')),status);
    const guide=node('details');
    guide.append(node('summary',t('Как запустить на телефоне','How to play on a phone')));
    const ios=node('p',t('iPhone · Откройте ссылку в Safari. В меню «Поделиться» выберите «На экран Домой».',
      'iPhone · Open the link in Safari. Choose Share → Add to Home Screen.'));
    const droid=node('p',t('Android · Откройте ссылку в Chrome. В меню ⋮ выберите «Добавить на главный экран» или «Установить».',
      'Android · Open the link in Chrome. Choose ⋮ → Add to Home screen or Install.'));
    guide.append(...(android?[droid,ios]:[ios,droid]),
      node('p',t('Сохраните ZIP в «Файлы» или «Загрузки». Откройте значок игры, нажмите «Добавить игру из ZIP» и выберите архив без распаковки.',
        'Save the ZIP to Files or Downloads. Launch the game from its icon, tap Add game from ZIP and select the unopened archive.')));
    if (file && !CFShare.supports(file)) guide.append(node('p',t('Чтобы отправить архив, скачайте его и нажмите «Поделиться» в файловом менеджере.',
      'Download the ZIP and use Share in your file manager.')));
    guide.ontoggle=()=>{if (guide.open) guide.scrollIntoView({block:'nearest'});};
    body.append(guide);
  }
  function records() {
    view(t('Файлы','Files'),()=>hub.close(),'compact files-view');
    saveButton('export-career',records);
    action(body,'import-career',t('Восстановить прогресс','Restore progress'),()=>el('load-backup').click());
    action(body,'share-build',t('Поделиться','Share'),shareBuild);
    const update=action(body,'update-game',t('Обновить игру','Update game'),()=>CFUpdate(update));
    update.setAttribute('aria-live','polite');
    action(body,'new-campaign',t('Сбросить прогресс','Reset progress'),resetCampaign);
    const list=run.oldSaves();
    if (list.length) body.append(node('h2',t('Прежние сохранения','Previous saves')));
    list.forEach(s=>action(body,null,s.SaveName+' · '+label(s.mMissionNumber,s.mMission_Phase),
      ()=>confirm(t('Продолжить эту игру','Resume this game'),replacement(true),()=>run.legacy(s),records)));
  }
  el('load-backup').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if (!file) return;
    try {
      if (file.size>4500000) throw Error();
      const d=run.parse(await file.text());
      confirm(t('Восстановить','Restore'),label(d.profile.current.mMissionNumber,d.profile.current.mMission_Phase)+'. '+replacement(d.legacy),
        ()=>run.replace(d.profile,d.battle),records);
    } catch {error(t('Проверьте файл и выбранную часть игры.','Check the backup file and selected game.'));}
  };
  el('missions').onclick=missions;
  el('personnel').onclick=()=>soldiers();
  el('records').onclick=records;
  function battle(number,step) {
    const badge=el('mode-label');
    badge.hidden=run.mode==='story';
    badge.textContent=(run.mode==='practice'?t('Тест','Test'):t('Повтор','Replay'))+' · '+number+'–'+step;
    badge.dataset.mission=number;
    badge.dataset.phase=step;
  }
  globalThis.CFHub={camp,menu,squadHelp,confirm,ask,missions,battle,result,insignia,restoring(value){ el('restoring').hidden=!value; }};
})();
