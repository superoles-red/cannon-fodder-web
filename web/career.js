// One campaign per part. A retry reads the last successful checkpoint.
// Practice and replay never write to that campaign, including on pagehide.
(() => {
  'use strict';
  const names = [], badges = [], t = CFPhone.t;
  const validInt = (n,min,max) => Number.isInteger(n) && n >= min && n <= max;
  const newToken = () => crypto.randomUUID?.() || crypto.getRandomValues(new Uint32Array(4)).join('-');
  const clone = obj => JSON.parse(JSON.stringify(obj));
  const alive = save => save.mMission_Troops.filter(s => s.mRecruitID >= 0);
  const fresh = () => ({version:1,part,current:null,archive:{},record:{},started:false,complete:false});
  const mission = s => s.mMissionNumber, phase = s => s.mMission_Phase;
  const sameStage = (a,b) => a && b && mission(a)===mission(b) && phase(a)===phase(b);
  let part, key, route, mode, missions, data, current, payload, revision;
  // Replaying a recorded pointer stream requires the original SDL size.
  // v9 and earlier used 34 rows. New battles have room for tall phones.
  let rows=40;
  let verified = 0, recovering = false;
  const checks = new Map();
  let journal, resume = false, playing = false, cursor = 0, position = 0, ready = false, test = false;
  let lastReport, invalidated = false, previousValue, staged, insigniaPixels;
  function read(k) {
    try { return JSON.parse(localStorage.getItem(k)); } catch { return null; }
  }
  function warn() {
    const note = document.getElementById('career-warning');
    note.hidden = false;
    note.textContent = t('Прогресс не записан. Сохраните копию в меню.', 'Progress not saved. Export a backup from the menu.');
  }
  function write() {
    if (mode !== 'story' || invalidated) return;
    try {
      if (read(key)?.revision !== revision) {
        invalidated = true;
        warn();
        return;
      }
      data.revision = newToken();
      localStorage.setItem(key,JSON.stringify(data));
      revision = data.revision;
      return true;
    } catch { warn(); }
  }
  function validSave(s) {
    if (!s || s.Campaign !== CFPackages[part].name || !validInt(mission(s),1,missions.length) ||
        !validInt(phase(s),1,missions[mission(s)-1].Phases.length) ||
        !validInt(s.mRecruit_NextID,0,360) || !validInt(s.mRecruits_Available_Count,0,360-s.mRecruit_NextID) ||
        !Array.isArray(s.mMission_Troops) || s.mMission_Troops.length !== 9 ||
        !validInt(s.mMission_Recruits_AliveCount,0,360) || !validInt(s.mMission_Recruitment,-1,0) ||
        s.DataVersion?.mGame !== part-1 || s.DataVersion.mName !== s.Campaign ||
        s.DataVersion.mPlatform !== 1 || s.DataVersion.mRelease !== 0 ||
        (s.Timestamp !== undefined && !validInt(s.Timestamp,0,Number.MAX_SAFE_INTEGER)) ||
        !validInt(s.SaveVersion,1,2) || typeof s.SaveName !== 'string' ||
        !validInt(s.mTroops_Away,0,360) || !validInt(s.mTroops_Home,0,32767)) return false;
    const heroes = s.mHeroes ?? [];
    if (!Array.isArray(heroes) || heroes.length>360 ||
        (s.mHeroesAtStart !== undefined && !validInt(s.mHeroesAtStart,0,heroes.length)) ||
        new TextEncoder().encode(JSON.stringify(s)).length > 262144) return false;
    const ids = new Set();
    for (const person of [...s.mMission_Troops,...heroes]) {
      if (!person || !validInt(person.mRank,0,15) || !validInt(person.mRecruitID,-1,s.mRecruit_NextID-1) ||
          (person.mPhaseCount !== undefined && !validInt(person.mPhaseCount,0,6)) || !validInt(person.mNumberOfKills ?? person.mKills,0,65535)) return false;
      if (person.mRecruitID < 0) continue;
      if (ids.has(person.mRecruitID)) return false;
      ids.add(person.mRecruitID);
    }
    return (s.mRecruits_Available_Count > 0 || alive(s).length > 0) &&
      s.mMission_Troops.every(p => validInt(p.field_6,0,255) && validInt(p.mNumberOfKills,0,65535)) &&
      heroes.every(p => p.mRecruitID >= 0 && validInt(p.mKills,0,65535));
  }
  const dictionary = obj => !!obj && typeof obj==='object' && !Array.isArray(obj);
  function validRecord(record) {
    return dictionary(record) && Object.entries(record).every(([id,r]) =>
      validInt(+id,0,359) && String(+id)===id && validInt(r?.phases,0,72) &&
      validInt(r.missions,0,24) && validInt(r.died ?? 0,0,24));
  }
  function validProfile(d) {
    if (d?.version !== 1 || d.part !== part || !validSave(d.current) ||
        !dictionary(d.archive) || !validRecord(d.record) ||
        (d.startRecord !== undefined && !validRecord(d.startRecord)) ||
        typeof d.token!=='string' || !d.token.length || typeof d.started!=='boolean' ||
        typeof d.complete!=='boolean' || (d.complete && (mission(d.current)!==missions.length ||
          phase(d.current)!==missions.at(-1).Phases.length))) return false;
    return Object.entries(d.archive).every(([n,s]) => validSave(s) && String(mission(s)) === n &&
      phase(s) === 1 && mission(s) <= mission(d.current));
  }
  function validJournal(j,profile=data) {
    return j && j.format===1 && (j.rows===undefined || j.rows===34 || j.rows===40) &&
      j.token===profile.token && profile.started && !profile.complete &&
      // Older journals only had a per-stage token. New ones also bind
      // the recording to the actual mission and phase loaded by the engine.
      ((j.number===undefined && j.step===undefined) ||
        (profile.current && j.number===mission(profile.current) && j.step===phase(profile.current))) &&
      validInt(j.ticks,1,150000) && validInt(j.hash,-2147483648,2147483647) &&
      Array.isArray(j.seed) && j.seed.length===6 && j.seed.every(n=>validInt(n,-32768,32767)) &&
      Array.isArray(j.events) && j.events.length <= j.ticks*3 && j.events[0]?.[0]===0 &&
      j.events.every((e,i)=>Array.isArray(e) && e.length===2 && validInt(e[0],0,3*j.ticks-1) &&
        validInt(e[1],0,0x3ffffff) && (!i || e[0] > j.events[i-1][0]));
  }
  function validVictory(saved) {
    if (saved?.format!=='victory-1' || saved.token!==data.token || !data.started ||
        !validSave(saved.end) || !sameStage(saved.end,current)) return false;
    const n=mission(current), p=phase(current);
    const last=p===missions[n-1].Phases.length;
    if (last && n===missions.length) return saved.next===null;
    return validSave(saved.next) && mission(saved.next)===(last?n+1:n) &&
      phase(saved.next)===(last?1:p+1);
  }
  // Optional points in the existing v1 journal. Older saves still replay to
  // their final hash. Never replace the stored journal on an unverified run.
  function readChecks(j) {
    checks.clear();
    if (!Array.isArray(j?.checks) || j.checks.length>16) return;
    for (const mark of j.checks) {
      if (Array.isArray(mark) && validInt(mark[0],1,j.ticks) && validInt(mark[1],-2147483648,2147483647))
        checks.set(mark[0],mark[1]);
    }
  }
  function prepare(id,args) {
    part = id;
    key = 'cf-career-v1-' + part;
    mode = 'story';
    try {
      route = JSON.parse(sessionStorage.getItem(key+'-route'));
      sessionStorage.removeItem(key+'-route');
      test = localStorage.getItem('cf-test-mode')==='on';
    } catch {}
    if (route?.mode==='practice' && test && validInt(route.number,1,24) && validInt(route.step,1,6)) {
      mode = 'practice';
      args.push('--mission',String(route.number),'--phase',String(route.step),'--skiphill','--skipbriefing');
    } else if (route?.mode==='replay') mode = 'replay';
    if (mode==='story') {
      const saved=read(key+'-battle'), profile=read(key);
      if (profile && validJournal(saved,profile)) rows=saved.rows ?? 34;
    }
    if (route || mode!=='story') args.push('--skipintro');
    document.getElementById('test-mode').checked = test;
  }
  function boot() {
    missions = JSON.parse(Module.FS.readFile('/Campaigns/'+CFPackages[part].name+'.ofc',{encoding:'utf8'})).Missions;
    const stored = read(key);
    revision = stored?.revision;
    if (stored && !validProfile(stored)) {
      data = fresh();
      invalidated = true;
      warn();
    } else data = stored || fresh();
    current = data.current;
    if (mode === 'replay') {
      current = data.archive[route.number];
      // A phase can come from an imported campaign with no mission archive.
      if ((current || route.single) && validSave(route.checkpoint) && mission(route.checkpoint)===route.number)
        current = route.checkpoint;
      if (!current) { mode = 'story'; current = data.current; }
    }
    if (mode === 'practice') current = null;
    if (mode === 'story' && data.token && !data.complete) {
      const saved = read(key+'-battle');
      if (validVictory(saved)) won(saved.end,saved.next);
      else if (validJournal(saved)) journal = saved;
    }
    resume = !!journal;
    readChecks(journal);
    const retry = route?.recovery;
    if (journal && retry?.token===journal.token && retry.hash===journal.hash &&
        checks.has(retry.tick) && retry.tick<journal.ticks) {
      const ticks = retry.tick;
      recovering = true;
      journal = {...journal,ticks,hash:checks.get(ticks),events:journal.events.filter(([n])=>n<3*ticks)};
      for (const n of checks.keys()) if (n>ticks) checks.delete(n);
    }
    if (!current) return 0;
    payload = JSON.stringify(current);
    return new TextEncoder().encode(payload).length;
  }
  function checkpoint(s) {
    current = mode === 'story' && data.complete ? data.current : s;
    if (mode === 'story' && !data.complete) {
      const same = sameStage(data.current,s);
      if (same && (phase(s)!==1 || data.archive[mission(s)]) &&
          JSON.stringify({...data.current,Timestamp:0})===JSON.stringify({...s,Timestamp:0})) return;
      if (!same) data.token = newToken();
      data.current = s;
      if (phase(s)===1 && !data.archive[mission(s)]) {
        data.archive[mission(s)] = clone(s);
        data.startRecord = clone(data.record);
      }
      write();
    }
  }
  // At the entrance to a phase, record its RNG and clocks. Store change
  // points for the normalised pointer, including neutral intervals.
  function begin(values,number,step) {
    CFHub.battle(number,step);
    if (mode !== 'story') return 0;
    verified = cursor = position = 0;
    playing = true;
    previousValue = undefined;
    if (journal && (!validJournal(journal) || number!==mission(current) || step!==phase(current))) {
      journal = null;
      resume = false;
      CFHub.restoring(false);
    }
    if (journal) {
      values.set(journal.seed);
      CFHub.restoring(true);
      return journal.ticks;
    }
    checks.clear();
    journal = {format:1,rows,number,step,token:data.token,seed:Array.from(values),events:[],ticks:0};
    data.started = true;
    write();
    return 0;
  }
  function input(x,y,buttons) {
    let value = ((x+1024)&4095) | (((y+1024)&4095)<<12) | ((buttons&3)<<24);
    if (playing && journal) {
      if (resume) {
        const events = journal.events;
        while (events[cursor+1]?.[0] <= position) cursor++;
        value = events[cursor][1];
      } else if (value !== previousValue) journal.events.push([position,value]);
      previousValue = value;
      ++position;
    }
    return value;
  }
  function checkpointDue() {
    return checks.has(position/3);
  }
  function tick(hash,remaining=0) {
    if (!playing || !journal) return true;
    if (resume) {
      if (remaining) {
        const n = journal.ticks-remaining;
        if (position===n*3 && checks.get(n)===hash) verified=n;
        return true;
      }
      resume = false;
      if (hash !== journal.hash || position !== journal.ticks*3) {
        playing = false;
        return false;
      }
      CFHub.restoring(false);
      if (recovering) {
        recovering = false;
        flush();
        const note = document.getElementById('career-warning');
        if (note.hidden) {
          const message=t('Бой продолжен с предыдущей точки','Resumed from the previous checkpoint');
          note.textContent=message;
          note.hidden=false;
          setTimeout(()=>{if (note.textContent===message) note.hidden=true;},3500);
        }
      }
      return true;
    }
    journal.ticks++;
    journal.hash = hash;
    if (journal.ticks===1 || journal.ticks % 48===0) {
      checks.set(journal.ticks,hash);
      if (checks.size>16) checks.delete(checks.keys().next().value);
      flush();
    }
    return true;
  }
  function flush() {
    if (!playing || resume || !journal?.ticks || invalidated || mode!=='story') return;
    if (read(key)?.revision !== revision) { warn(); return; }
    // A page can hide between interrupts. Persist only complete engine steps.
    const end = journal.ticks*3;
    let len = journal.events.length;
    while (len && journal.events[len-1][0]>=end) --len;
    staged = {...journal,checks:[...checks],events:journal.events.slice(0,len)};
    try { localStorage.setItem(key+'-battle', JSON.stringify(staged)); } catch { warn(); }
  }
  function clearBattle(remove=true) {
    playing = resume = false;
    journal = staged = null;
    if (remove && mode === 'story' && !invalidated && read(key)?.revision === revision) {
      try { localStorage.removeItem(key+'-battle'); } catch {}
    }
  }
  // Replace the old input stream as soon as the victory banner appears.
  // Never let a subsequent pagehide put the last seconds of combat back.
  // The normal end of the animation commits the final tally. If the app
  // closes earlier, boot() can commit this snapshot exactly once instead.
  function sealVictory(end,next) {
    if (mode!=='story' || !playing || resume || invalidated) return;
    const snapshot = {format:'victory-1',token:data.token,end,next};
    if (!validVictory(snapshot) || read(key)?.revision!==revision) return warn();
    clearBattle(false);
    try { localStorage.setItem(key+'-battle',JSON.stringify(snapshot)); }
    catch { warn(); }
  }
  function won(end,next) {
    const n = mission(end), finalPhase = !next || mission(next)!==n;
    lastReport = {end,finalPhase,next,entry:current};
    if (mode==='story') {
      const record = id => data.record[id] ||= {phases:0,missions:0};
      for (const p of alive(end)) {
        const old = alive(current).find(v=>v.mRecruitID===p.mRecruitID);
        const r = record(p.mRecruitID);
        if (p.mPhaseCount > (old?.mPhaseCount||0)) ++r.phases;
        if (finalPhase && p.mPhaseCount) ++r.missions;
      }
      for (const hero of (end.mHeroes||[]).slice(current.mHeroes?.length || 0))
        record(hero.mRecruitID).died = n;
      data.complete = !next;
      current = data.current = next || end;
      data.token = newToken();
      const committed=write();
      clearBattle(!!committed);
    }
  }
  function advance() {
    const next=lastReport?.next;
    if (!next) return;
    const number=mission(next), step=phase(next);
    if (mode==='practice') return restart({mode,number,step});
    // A replay of the phase we just won rejoins the real campaign at
    // its saved checkpoint, never with the replay's kills or casualties.
    if (mode==='replay' && route.single && !data.complete && sameStage(next,data.current))
      return restart({mode:'story',auto:true});
    route={mode,number,step,auto:lastReport.finalPhase};
    ready=true;
  }
  function result(status) {
    ready = false;
    if (status===-1) {
      playing = resume = false;
      if (journal && !route?.recovery && !invalidated && read(key)?.revision===revision) {
        // One clean restart only. Without verified points (v8), retry the
        // complete recording once. A second failure leaves the backup intact.
        const recovery={token:journal.token, hash:journal.hash, tick:verified};
        CFHub.restoring(true);
        if (restart({mode:'story',auto:true,recovery})) return;
      }
      CFHub.restoring(false);
    } else if (status===0) {
      CFHub.restoring(false);
      clearBattle();
    }
    CFHub.result(status,lastReport);
  }
  function restart(request={mode:'story'}) {
    try {
      sessionStorage.setItem(key+'-route', JSON.stringify(request));
      const url = new URL(location.href);
      if (!url.hash.startsWith('#play=')) {
        url.searchParams.delete('manage');
        url.searchParams.set('part',part);
      }
      if (url.href !== location.href) history.replaceState(null,'',url.href);
      location.reload();
      return true;
    } catch { warn(); }
  }
  function replayPhase(entry) {
    // The victory is already durable. Replay the pre-battle snapshot in
    // isolation, without undoing the next checkpoint or crediting kills twice.
    if (!validSave(entry)) throw Error(t('Нет исходного состава','No initial squad on record'));
    return restart({mode:'replay',number:mission(entry),checkpoint:entry,single:true,auto:true});
  }
  function retry(whole=false) {
    if (mode === 'replay') return restart({...route,checkpoint:current,auto:true});
    if (mode === 'practice') return restart(route);
    clearBattle();
    if (whole) {
      const n = mission(current);
      if (data.archive[n]) {
        data.current = clone(data.archive[n]);
        data.record = clone(data.startRecord || {});
        data.complete = false;
        data.token = newToken();
        write();
      }
    }
    restart({mode:'story',auto:true});
  }
  function replace(d, battle=null) {
    if (!validProfile(d)) throw Error(t('Нужна копия этой части игры.','Select a backup for this game.'));
    if (read(key)?.revision !== revision) throw Error(t('Игра открыта в другой вкладке.','Another tab changed this campaign.'));
    if (battle && !validJournal(battle,d)) throw Error(t('Файл боя повреждён.','Damaged battle data.'));
    const oldBattle = localStorage.getItem(key+'-battle');
    const next = {...d,revision:newToken()};
    try {
      // The profile is the commit point. Restore the old journal if quota
      // prevents writing either record, before leaving this screen.
      if (battle) localStorage.setItem(key+'-battle',JSON.stringify(battle));
      else localStorage.removeItem(key+'-battle');
      localStorage.setItem(key,JSON.stringify(next));
    } catch {
      if (oldBattle===null) localStorage.removeItem(key+'-battle');
      else localStorage.setItem(key+'-battle',oldBattle);
      throw Error(t('Не удалось записать прогресс.','Could not store progress.'));
    }
    playing=false;
    restart();
  }
  function reset() {
    if (read(key)?.revision !== revision) return warn();
    clearBattle();
    try { localStorage.removeItem(key); } catch { return warn(); }
    restart();
  }
  function oldSaves() {
    const saved = [];
    for (const file of Module.FS.readdir('/Saves')) {
      if (!/\.ofg$/i.test(file)) continue;
      try {
        const s = JSON.parse(Module.FS.readFile('/Saves/'+file,{encoding:'utf8'}));
        s.mMission_Phase ??= s.mMissionPhase || 1;
        if (validSave(s)) saved.push(s);
      } catch {}
    }
    return saved.sort((a,b)=>b.Timestamp-a.Timestamp);
  }
  function legacy(s) {
    const d = fresh();
    d.current = s;
    d.started = true;
    d.token = newToken();
    replace(d);
  }
  function backup() {
    flush();
    const saved = !playing && read(key+'-battle');
    const battle = validJournal(saved) ? saved : staged || journal;
    const content = {format:'cf-mobile-1',profile:data,battle};
    return new File([JSON.stringify(content)], 'Cannon Fodder '+part+' - '+mission(data.current)+'-'+phase(data.current)+'.json',{type:'application/json'});
  }
  function parse(text) {
    const obj = JSON.parse(text);
    if (obj?.Campaign && !obj.format) obj.mMission_Phase ??= obj.mMissionPhase || 1;
    if (validSave(obj)) {
      const profile = fresh();
      profile.current = obj;
      profile.started = true;
      profile.token = newToken();
      return {profile,legacy:true};
    }
    if (obj.format!=='cf-mobile-1' || !validProfile(obj.profile) || (obj.battle && !validJournal(obj.battle,obj.profile))) throw Error('campaign');
    return obj;
  }
  function palette(heap,base) {
    if (!insigniaPixels || badges.length) return;
    for (let r=0; r<16; ++r) {
      const icon=document.createElement('canvas');
      icon.width=icon.height=12;
      const ctx=icon.getContext('2d'), img=ctx.createImageData(12,12);
      for(let y=0;y<12;y++) for(let x=0;x<12;x++) {
        const i=insigniaPixels[48*(r*16+y)+x], c=base+4*i;
        if (i) img.data.set([heap[c+2],heap[c+1],heap[c],255],(y*12+x)*4);
      }
      ctx.putImageData(img,0,0);
      badges.push(icon);
    }
  }
  function testMode(on) {
    test=on;
    try { localStorage.setItem('cf-test-mode',on?'on':'off'); } catch {}
  }
  addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
  globalThis.CFRun = {names,badges,prepare,boot,checkpoint,checkpointDue,begin,input,tick,flush,sealVictory,won,result,
    retry,replayPhase,restart,reset,legacy,oldSaves,backup,replace,parse,alive,palette,testMode,
    insignia(heap,address) { insigniaPixels=heap.slice(address,address+48*16*16); },
    invalid(){ invalidated=true; warn(); },
    advance,
    take(){ const v=ready; ready=false; return v; },
    get rows(){return rows;},get resume(){return resume;}, get payload(){return payload;}, get mode(){return mode;},
    get missions(){return missions;}, get data(){return data;}, get current(){return current;},
    get test(){return test;},get route(){return route;},get part(){return part;}};
})();
