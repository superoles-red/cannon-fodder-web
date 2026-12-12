(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const t = CFPhone.t, run = CFRun;
  const title = key => CFText.language==='ru' ? CFText.translate(key) || key : key;
  const hub=el('hub'), body=el('hub-body'), tabs=el('hub-tabs'), footer=el('hub-foot');
  const number = n => String(n).padStart(2,'0');
  const label = (m,p) => t('Миссия ','Mission ')+m+' · '+t('Этап ','Phase ')+p+'/'+run.missions[m-1].Phases.length;
  let back;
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
  function view(name,goBack=()=>hub.close(),type='') {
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
    el('part-title').hidden=false;
    el('part-title').textContent=CFPackages[run.part].name;
    const replay=run.mode==='replay';
    el('mission').textContent = replay ? t('Повтор · ','Replay · ')+label(m,p) : label(m,p);
    if (!replay && run.data?.complete) {
      el('mission').textContent=t('Кампания завершена','Campaign complete');
      el('reserves').textContent=t('В строю ','Active ')+run.alive(run.current).length+
        t(' · В резерве ',' · Reserve ')+run.current.mRecruits_Available_Count;
      el('advance').textContent=t('Выбрать миссию','Choose mission');
    } else {
      el('advance').textContent = replay ? t('Переиграть','Replay') :
        run.resume ? t('Продолжить бой','Resume battle') :
        run.data?.started ? t('Продолжить','Continue') : t('Начать игру','Start game');
    }
    el('missions').hidden=replay;
    el('personnel').hidden=replay;
    el('camp-actions').hidden=replay;
    el('missions').textContent=run.test ? t('Все этапы','All phases') : t('Миссии','Missions');
  }
  function menu(inBattle) {
    const story=run.mode==='story', inCamp=el('player').dataset.scene==='camp';
    el('home').hidden=story && inCamp;
    el('retry').hidden=!inBattle;
    el('restart-mission').hidden=!inBattle || !story || !run.data?.archive[run.current?.mMissionNumber] || run.current.mMission_Phase===1;
    el('new-campaign').hidden=!story || !inCamp;
    el('records').hidden=!inCamp || !story;
    el('progress-note').textContent=story ? t('Прогресс сохраняется автоматически.','Progress saves automatically.') :
      t('Прохождение кампании не изменится.','Campaign progress stays unchanged.');
    el('home').textContent = story ? t('В лагерь','Back to camp') : t('К миссиям','Missions');
  }
  const exit = (toList=false) => {
    run.flush();
    run.restart({mode:'story',list:toList});
  };
  el('home').onclick=()=>exit(run.mode!=='story');
  el('retry').onclick=()=>confirm(t('Повторить этап','Retry phase'),
    t('Отряд вернётся к началу этого этапа.','Your squad will return to the start of this phase.'),()=>run.retry());
  const restartMission = goBack=>confirm(t('Начать миссию заново','Restart mission'),
    t('Вернётся состав на начало миссии. Результаты её этапов будут отменены.',
      'Restore the original squad and undo progress in this mission.'),()=>run.retry(true),goBack);
  el('restart-mission').onclick=()=>restartMission();
  el('new-campaign').onclick=()=>confirm(t('Новая кампания','New campaign'),
    t('Текущее прохождение этой части будет заменено. Копию можно скачать в разделе «Прогресс кампании».',
      'This will replace your current campaign. You can export a copy under Campaign data.'),()=>run.reset());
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
        active ? (data.started?t('Продолжить · Этап ','Continue · Phase '):t('Начать · Этап ','Start · Phase '))+step+'/'+item.Phases.length :
        replay ? t('Пройдена · Повтор','Complete · Replay') :
        n<at ? t('Нет исходного состава','No initial squad on record') : t('Закрыта','Locked');
      b.append(node('b',number(n)),node('strong',title(item.Name)),node('small',status));
    });
    if (!run.test && at>2) requestAnimationFrame(()=>el('mission-'+at)?.scrollIntoView({block:'center'}));
  }
  function soldiers(dead=false) {
    const save=run.current;
    view(t('Мой отряд','My squad'),()=>hub.close(),'personnel');
    const live=run.alive(save), lost=save.mHeroes||[];
    action(tabs,'survivors',t('В строю · ','Active · ')+live.length,()=>soldiers()).setAttribute('aria-pressed',String(!dead));
    action(tabs,'memorial',t('Память · ','Fallen · ')+lost.length,()=>soldiers(true)).setAttribute('aria-pressed',String(dead));
    if (dead&&!lost.length) body.append(node('p',t('Все бойцы живы.','No soldiers lost.')));
    for(const person of dead?[...lost].reverse():live) {
      const id=person.mRecruitID, record=run.data.record[id], rank=person.mRank;
      const card=node('article');
      const badge=run.badges[rank];
      if (badge) {
        const icon=badge.cloneNode();
        icon.getContext('2d').drawImage(badge,0,0);
        card.append(icon);
      }
      const info=node('div');
      info.append(node('strong',run.names[id]),node('span',t('Звание ','Rank ')+(rank+1)+t(' · Личный счёт ',' · Kills ')+(person.mNumberOfKills??person.mKills)));
      const stats=t('Миссии ','Missions ')+(record?.missions||0)+t(' · Этапы ',' · Phases ')+(record?.phases||0);
      info.append(node('small',stats));
      if (dead && record?.died) info.append(node('small',t('Погиб в миссии ','Fell in mission ')+record.died));
      card.append(info);
      body.append(card);
    }
    footer.append(node('span',t('В резерве ','Reserve ')+save.mRecruits_Available_Count+
      (save.mMissionNumber<24?t(' · После миссии ещё 15 новобранцев',' · 15 new recruits after this mission'):'')));
  }
  function result(status,report) {
    CFPhone.leave();
    el('menu-key').hidden=true;
    const practice=run.mode==='practice',story=run.mode==='story';
    const n=run.current?.mMissionNumber||run.route?.number;
    const p=run.current?.mMission_Phase||run.route?.step;
    const name=status===-1 ? t('Бой не восстановлен','Could not resume battle') :
      status===0?t('Этап не пройден','Phase failed'):
      status===1?t('Этап пройден','Phase complete'):
      status===2?t('Миссия выполнена','Mission complete'):t('Кампания завершена','Campaign complete');
    const reopen=()=>result(status,report);
    view(name,null,'compact report');
    tabs.append(node('small',label(n,p)));
    body.append(node('h2',title(run.missions[n-1].Phases[p-1].Name)));
    if(status<=0) {
      body.append(node('p',story ? t('Можно повторить этап с прежним составом. Резерв не уменьшится.',
        'Retry with the original squad and reserve.') : t('Кампания не изменилась.','Campaign unchanged.')));
      action(footer,'try-again',t('Повторить этап','Retry phase'),()=>run.retry(),'primary');
      if (story && p>1 && run.data.archive[n])
        action(footer,'retry-mission',t('Начать миссию заново','Restart mission'),()=>restartMission(reopen));
    } else {
      const troops=run.alive(report.end), fallen=(report.end.mHeroes||[]).slice(report.entry?.mHeroes?.length||0);
      body.append(node('p',t('В строю ','Active ')+troops.length+t(' · В резерве ',' · Reserve ')+report.end.mRecruits_Available_Count));
      if(fallen.length) body.append(node('p',t('Погибли · ','Fallen · ')+fallen.map(v=>run.names[v.mRecruitID]).join(', ')));
      if(report.finalPhase && report.entry) {
        const promoted=troops.filter(v=>v.mRank>(run.alive(report.entry).find(s=>s.mRecruitID===v.mRecruitID)?.mRank??v.mRank));
        if(promoted.length) body.append(node('p',t('Повышены · ','Promoted · ')+promoted.map(v=>run.names[v.mRecruitID]).join(', ')));
      }
      if (status!==3 && !practice && (status===1||story))
        action(footer,'next-stage',status===1?t('Следующий этап','Next phase'):t('Следующая миссия','Next mission'),()=>{
          hub.close();run.advance();
        },'primary');
      if (practice) action(footer,'try-again',t('Повторить этап','Retry phase'),()=>run.retry());
    }
    action(footer,'report-home',story?t('В лагерь','Back to camp'):t('К миссиям','Missions'),()=>exit(!story));
  }
  const replacement=legacy=>t('Текущее прохождение этой части будет заменено. Другие части и исходные записи сохранятся.',
    'Replace this campaign only. Other games and original saves stay intact.') +
    (legacy?t(' В старом файле нет составов прошлых миссий. Статистика этапов начнётся с этой записи.',
      ' Older files lack past mission squads. Phase statistics begin with this save.'):'');
  function records() {
    view(t('Прогресс кампании','Campaign data'),()=>hub.close(),'compact');
    body.append(node('p',label(run.data.current.mMissionNumber,run.data.current.mMission_Phase)));
    action(body,'export-career',t('Скачать копию','Download backup'),()=>{
      const file=run.backup();
      const link=node('a');
      link.href=URL.createObjectURL(file);link.download=file.name;
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    });
    action(body,'import-career',t('Восстановить из файла','Restore from file'),()=>el('load-backup').click());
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
  globalThis.CFHub={camp,menu,missions,battle,result,restoring(value){ el('restoring').hidden=!value; }};
})();
