(() => {
  'use strict';
  const water = document.getElementById('water');
  const model = document.getElementById('fish');
  const params = new URLSearchParams(location.search);
  if(params.get('layer')==='alert'){
    document.title='敵人登場｜全螢幕 OBS';
    const arrival=new FishArrival(document.getElementById('enemy-alert'));
    if(params.get('preview')==='1'){
      const demo=()=>arrival.show({name:'潮礁守衛',introMs:1600});
      setTimeout(demo,350);setInterval(demo,6000);
    }else{
      const stream=new EventSource('/api/chat/overlay-stream?fish=1');
      stream.addEventListener('fish-start',e=>arrival.show(JSON.parse(e.data).battle));
      stream.addEventListener('fish-end',()=>arrival.clear());
    }
    return;
  }
  const reef = document.getElementById('reef');
  reef.hidden = params.get('background') !== 'reef';
  const drawReef = reef.hidden ? null : createReefScenery(water);
  if(drawReef)drawReef(0);
  const preview = params.get('preview') === '1';
  const announce=createTankChime(params,preview);
  const sixPreview=preview && params.get('count')==='6';
  const roleNames={tank:'坦克',dps:'輸出',support:'輔助'};
  const phase=document.getElementById('six-phase');
  document.getElementById('tank-glass').hidden=false;
  const gauge = document.getElementById('journey');
  const distanceLabel = gauge.querySelector('b'), speedLabel = gauge.querySelector('small');
  let journey = {live:preview, metres:0, speed:0}, receivedAt = performance.now();
  let previewMetres = 0, previewAt = receivedAt;
  const chestPanel=document.getElementById('chest-school'), chestList=chestPanel.querySelector('ol');
  const ballotHeading=chestPanel.querySelector('small'), ballotMeta=chestPanel.querySelector('.ballot-banner em');
  let drawnChest='', layoutKey='', pollState=null;
  let lastPollReminder, lastChestReminder;
  function drawChest(clock){
    const result=journey.result, chest=journey.chest;
    const poll=!encounter.active && (!chest || chest.endsAt<=clock) && !(result?.until>clock) ? pollState : null;
    const page=poll ? Math.floor(clock/5000)%Math.ceil(poll.options.length/3) : 0;
    let c=chest, laneSlots;
    if(poll){
      const options=poll.options.slice(page*3,page*3+3);
      laneSlots=options.length===2?[0,2]:options.length===1?[1]:[0,1,2];
      c={id:'poll-'+poll.id+'-'+page,options:options.map(name=>({name})),votes:poll.votes.slice(page*3,page*3+3)};
    }
    const active=c && (poll || journey.live && c.endsAt>clock);
    const opened=journey.live && result && result.until>clock;
    chestPanel.hidden=!active && !opened;
    if(!chestPanel.hidden){
      const id=active?c.id+JSON.stringify(c.options):result.chest+'-open';
      if(drawnChest!==id){
        if(poll && poll.id!==lastPollReminder){
          lastPollReminder=poll.id;announce('poll:'+poll.id, poll.options.length !== 3);
        }else if(active && !poll && c.id!==lastChestReminder){
          lastChestReminder=c.id;announce('chest:'+c.id, false);
        }
        drawnChest=id;chestList.replaceChildren();
        (active?c.options:[{name:result.name}]).forEach((r,i)=>{
          const row=document.createElement('li'), head=document.createElement('div');
          const emblem=document.createElement('i'), label=document.createElement('b'), tally=document.createElement('span');
          head.className='ballot-heading';emblem.className='ballot-emblem';emblem.setAttribute('aria-hidden','true');
          const lane=poll?laneSlots[i]:active?i:result.winner;
          row.dataset.lane=String(lane);
          row.dataset.long=String(Array.from(r.name).length>12);
          if(poll){
            emblem.textContent=String.fromCharCode(65+page*3+i);
            row.style.gridColumn=String(lane+1);
          }else{
            const icon=new Image();
            icon.src='chest.png';icon.alt='';emblem.append(icon);
          }
          label.textContent=poll?r.name:['左','中','右'][lane]+'箱 · '+r.name;
          tally.className='vote-tally';
          head.append(emblem,label,tally);row.append(head);chestList.append(row);
        });
      }
      chestPanel.dataset.open=String(!!opened && !active);
      chestPanel.dataset.poll=String(!!poll);
      const text=poll?poll.question:active?'航程寶箱投票':'寶箱開啟';
      const meta=poll?(poll.options.length>3?(page+1)+' / '+Math.ceil(poll.options.length/3):''):
        active?Math.max(0,Math.ceil((c.endsAt-clock)/1000))+' 秒':'';
      if(ballotHeading.textContent!==text){
        ballotHeading.textContent=text;
        chestPanel.dataset.long=String(Array.from(text).length>30);
      }
      if(ballotMeta.textContent!==meta){ballotMeta.textContent=meta;ballotMeta.hidden=!meta;}

    }
    const stamp=active ? JSON.stringify([c.id,poll?.votes || c.votes,c.options]) : '';
    if(stamp!==layoutKey){
      layoutKey=stamp;
      water.toggleAttribute('data-chest',!!active);
      if(active){
        const total=(poll?.votes || c.votes || []).reduce((sum,n)=>sum+n,0);
        [...chestList.children].forEach((row,i)=>drawVoteFish(row,c.votes?.[i] || 0,total));
      }
    }
    water.toggleAttribute('data-stars',journey.live && journey.effects?.stars>clock);
    water.toggleAttribute('data-firework',journey.live && journey.effects?.firework>clock);
  }
  function drawVoteFish(row,count,total){
    const tally=row.querySelector('.vote-tally');
    if(tally.textContent!=='×'+count){
      if(tally.textContent && !reduceMotion.matches){
        tally.animate([{transform:'scale(1)'},{transform:'scale(1.16)'},{transform:'scale(1)'}],{duration:360});
      }
      tally.textContent='×'+count;
    }
    tally.setAttribute('aria-label',count+' 票');
    row.style.setProperty('--share',total ? count/total : 0);
    let group=row.querySelector('.vote-school');
    if(!group){
      group=document.createElement('div');
      group.className='vote-school';
      group.setAttribute('aria-hidden','true');
      row.append(group);
    }
    const visible=Math.min(24,count);
    group.style.setProperty('--columns',Math.max(1,Math.min(6,visible,Math.ceil(Math.sqrt(visible*2)))));
    while(group.childElementCount>visible)group.lastElementChild.remove();
    while(group.childElementCount<visible){
      const fish=document.createElement('i');
      fish.className='vote-fish';
      fish.style.setProperty('--phase',(-Math.random()*.84)+'s');
      group.append(fish);
    }
  }
  function drawJourney(now) {
    let {live, metres, speed} = journey;
    if (preview) {
      previewMetres += Math.max(0, now - previewAt) * journey.speed / 60000;
      previewAt = now;
      speed = encounter.active || journey.chest?.endsAt>Date.now() ? 0 : 10*[...viewers.values()].filter(f => !f.dead).length;
      journey.speed = speed;
      metres = previewMetres;
    } else {
      // Stop projecting if the feed stalls. The next server snapshot resynchronizes every source.
      metres += speed * Math.min(4500, Math.max(0, now - receivedAt)) / 60000;
    }
    drawChest(preview?Date.now():(journey.now || Date.now())+Math.max(0,now-receivedAt));
    gauge.hidden = !live;
    const distance = metres.toFixed(1) + ' m', rate = speed + ' m/min';
    if (distanceLabel.textContent !== distance) distanceLabel.textContent = distance;
    if (speedLabel.textContent !== rate) speedLabel.textContent = rate;
    if (!reef.hidden) {
      drawReef(metres);
      reef.style.setProperty('--near', -(metres * 4.2 % 960) + 'px');
      reef.style.setProperty('--far', -(metres * 1.5 % 960) + 'px');
    }
  }
  const raidBoard = document.getElementById('raid-board');
  let raidNames = [], raidPage = 0, raidPageTimer;
  function drawRaidPage() {
    clearTimeout(raidPageTimer);
    const rows = Math.max(1, Math.floor((water.clientHeight - gauge.offsetHeight - 28) /
      parseFloat(getComputedStyle(raidBoard).lineHeight)));
    const pages = Math.ceil(raidNames.length / rows);
    if (raidPage >= pages) raidPage = 0;
    const names = raidNames.slice(raidPage * rows, (raidPage + 1) * rows);
    raidBoard.replaceChildren(...names.map(name => {
      const item = document.createElement('li');
      item.dir = 'auto';
      const label = document.createElement('span');
      label.textContent = name;
      item.append(label);
      return item;
    }));
    if (!reduceMotion.matches) {
      for (const label of raidBoard.querySelectorAll('span')) {
        const overflow = label.scrollWidth - label.clientWidth;
        if (overflow <= 0) continue;
        label.animate([{transform:'translateX(0)', offset:.15},
          {transform:'translateX(-' + overflow + 'px)', offset:.85}],
          {duration:pages > 1 ? 6200 : Math.max(5000, overflow * 36), iterations:Infinity, direction:'alternate'});
      }
    }
    if (pages > 1) raidPageTimer = setTimeout(() => {
      raidPage = (raidPage + 1) % pages;
      drawRaidPage();
    }, 6500);
  }
  function setRaidBoard(names) {
    if (names.length === raidNames.length && names.every((name, i) => name === raidNames[i])) return;
    raidNames = names;
    raidPage = 0;
    raidBoard.hidden = !names.length;
    water.toggleAttribute('data-raiders', !!names.length);
    drawRaidPage();
    resize();
  }
  function receiveJourney(state) {
    if (!state) return;
    journey = state;
    receivedAt = performance.now();
    drawJourney(receivedAt);
    setRaidBoard(state.live ? state.raiders || [] : []);
  }
  const noticeLayer=document.getElementById('tank-notice'), portrait=noticeLayer.querySelector('.notice-avatar');
  const canopy=model.content.querySelector('.parachute').cloneNode(true);
  canopy.removeAttribute('class');
  noticeLayer.querySelector('.notice-canopy').append(canopy);
  // The live feed carries kind and the server-normalized action, also on reconnect.
  const noticeDesigns=new Map([
    ['透過綠界斗內','ecpay'],['送出小奇點','bits'],['贈送會員','gift'],['贈送訂閱','gift'],
    ['續訂頻道','anniversary'],['慶祝會員里程碑','anniversary']
  ]);
  let noticeTimer=0, runningNotice='', noticeQueue=[], noticeOffset=0;
  function renderNotice(){
    clearTimeout(noticeTimer);
    const now=Date.now()+noticeOffset;
    noticeQueue=noticeQueue.filter(n=>n.endsAt>now);
    const next=noticeQueue[0];
    if(!next || next.startsAt>now){
      runningNotice='';noticeLayer.hidden=true;
      if(next)noticeTimer=setTimeout(renderNotice,Math.max(1,next.startsAt-now));
      return;
    }
    if(runningNotice!==next.id){
      runningNotice=next.id;
      announce('notice:'+next.id);
      noticeLayer.dataset.design=noticeDesigns.get(next.action) || next.kind || 'donation';
      noticeLayer.querySelector('bdi').textContent=next.name;
      noticeLayer.querySelector('strong').textContent=next.action;
      noticeLayer.hidden=false;
      for(const animation of noticeLayer.getAnimations({subtree:true}))animation.currentTime=0;
    }
    if(portrait.getAttribute('src')!==(next.avatar || null)){
      portrait.hidden=true;
      portrait.onload=()=>{if(portrait.naturalWidth)portrait.hidden=false;};
      portrait.onerror=()=>{portrait.hidden=true;};
      if(next.avatar)portrait.src=next.avatar;else portrait.removeAttribute('src');
    }
    noticeLayer.querySelector('.notice-value').textContent=next.detail || '';
    noticeTimer=setTimeout(renderNotice,Math.max(1,next.endsAt-now));
  }
  function receiveNotices(items,now,replace=false){
    noticeOffset=(now || Date.now())-Date.now();
    if(replace)noticeQueue=[];
    for(const n of items || []){
      const previous=noticeQueue.find(old=>old.id===n.id);
      if(previous)Object.assign(previous,n);else noticeQueue.push(n);
    }
    noticeQueue.sort((a,b)=>a.startsAt-b.startsAt);
    renderNotice();
  }
  let sixPlan;
  const tiers = ['C', 'B', 'A', 'S', 'SS'];
  const crownTier = tiers.includes(params.get('crown')) ? params.get('crown') : 'A';
  const viewers = new Map(), seen = new Set();
  const encounter = new FishEncounter(water, preview, params.get('boss') !== 'off');
  let order = 0;
  const idleLimit = 20 * 60 * 1000;
  const chatWindow = 5 * 60 * 1000;
  const exitDuration = 8000;
  let frame = 0, lastFrame = 0;
  let scale, targetScale, rangeX, rangeY;
  let speechLimit, leftInset = 0;
  function resize() {
    leftInset = raidBoard.hidden ? 0 : raidBoard.offsetWidth + 12;
    const w = water.clientWidth - leftInset, h = water.clientHeight;
    const viewportScale = Math.min(1, w / 136, h / 160);
    const crowdScale = Math.sqrt(w * h / (Math.max(1, viewers.size) * 136 * 140));
    targetScale = encounter.arrange([...viewers.values()], w, h, Math.min(viewportScale, crowdScale));
    // Keep the smaller battle size when the boss leaves; grow while swimming out.
    setScale(encounter.active || !scale ? targetScale : Math.min(scale, viewportScale));
    for (const f of viewers.values()) place(f);
  }
  function setScale(value) {
    scale = value;
    const limit = Math.min(208, (water.clientWidth - leftInset - 6) / Math.max(.01, scale));
    if (limit !== speechLimit) {
      speechLimit = limit;
      water.style.setProperty('--speech-width', limit + 'px');
      for (const f of viewers.values()) f.speechWidth = f.speech.offsetWidth;
    }
    rangeX = Math.max(0, water.clientWidth - leftInset - 136 * scale);
    rangeY = Math.max(0, water.clientHeight - 160 * scale);
  }
  function place(f) {
    if (f.dead && f.frozen) {
      const {x,y,s} = f.frozen;
      f.node.style.transform = 'translate('+Math.min(x,Math.max(0,water.clientWidth-136*s))+'px,'+
        Math.min(y, Math.max(0,water.clientHeight-110*s))+'px) scale('+s+')';
      return;
    }
    f.node.style.transform = 'translate(' + (leftInset + f.x * rangeX) + 'px,' + (50 * scale + f.y * rangeY) + 'px) scale(' + scale + ')';
    f.node.dataset.facing = f.direction > 0 ? 'right' : 'left';
    if (!f.speech.hidden && scale > 0) {
      const anchor = f.direction > 0 ? 94 : 42;
      const x = leftInset + f.x * rangeX;
      const honored = f.node.dataset.firstIncense === 'true' || f.node.dataset.parachute === 'true';
      const preferred = honored ? (f.direction > 0 ? 108 : 28 - f.speechWidth) : anchor - f.speechWidth / 2;
      const left = Math.max((leftInset + 2 - x) / scale, Math.min(preferred,
        (water.clientWidth - 2 - x) / scale - f.speechWidth));
      f.speech.style.left = left + 'px';
      f.speech.style.setProperty('--tail', Math.max(6, Math.min(f.speechWidth - 16, anchor - left - 5)) + 'px');
    }
  }
  encounter.boss.querySelector("img").addEventListener("load",resize);
  new ResizeObserver(() => {
    if (!raidBoard.hidden) drawRaidPage();
    resize();
  }).observe(water);
  resize();

  function tierOf(value) {
    const raw = String(value || '').trim().toUpperCase();
    if (tiers.includes(raw)) return raw;
    if (/鯉[市事]長/.test(raw)) return 'A';
    if (/鯉長/.test(raw)) return 'B';
    if (/鯉民/.test(raw)) return 'C';
    return null;
  }
  function chatTier(d) {
    const badges = Object.values(d.badges || {}).map(b => typeof b === 'string' ? b : b?.label || b?.name || '');
    const candidates = [d.membershipTier, d.membershipLevelName, d.membership?.levelName, ...badges];
    const rank = Math.max(-1, ...candidates.map(t => tiers.indexOf(tierOf(t))));
    if (rank >= 0) return tiers[rank];
    return d.isMember || d.isSubscriber || badges.some(b => /會員|メンバー|サブスク|subscriber|member|訂閱/i.test(b)) ? 'C' : null;
  }
  function dress(f) {
    const rank = Math.max(tiers.indexOf(f.platformTier), tiers.indexOf(f.profileTier));
    f.node.dataset.dress = rank >= tiers.indexOf(crownTier) ? 'crown' : rank >= 0 ? 'sash' : 'plain';
  }
  async function resolveProfile(f, platform, id) {
    if (performance.now() < f.nextLookup || !['youtube', 'twitch'].includes(platform) || !id) return;
    f.nextLookup = performance.now() + 60000;
    try {
      const r = await fetch('/api/chat/viewer-profile?' + new URLSearchParams({ platform, userId: id }), {
        credentials: 'omit', signal: AbortSignal.timeout(4000)
      });
      if (!r.ok) throw new Error('profile');
      const p = await r.json();
      f.profileTier = tierOf(p.membershipTier) || (p.isMember ? 'C' : null);
      dress(f);
    } catch { f.nextLookup = performance.now() + 10000; }
  }
  function removeFish(key) {
    viewers.get(key).node.remove();
    viewers.delete(key);
  }
  function makeFish(key, start, seenAt = Date.now(), row) {
    if (viewers.size >= 70) removeFish(viewers.keys().next().value);
    const node = model.content.firstElementChild.cloneNode(true);
    water.append(node);
    node.style.setProperty('--phase', -Math.random() * .84 + 's');
    const f = { node, order: order++, speech: node.querySelector('.speech'), label: node.querySelector('.viewer-name'), x: start?.[0] ?? Math.random(),
      y: start?.[1] ?? Math.random(), direction: 1,
      phase: Math.random() * Math.PI * 2, speed: 12 + Math.random() * 11, nextLookup: 0 };
    f.lastSeen = seenAt;
    f.joined = Math.min(seenAt, row?.swimSince ?? seenAt);
    f.chatCount = row?.chatCount ?? 0;
    f.laneOffset = 0;
    setSwimDepth(f, activityDepth(f, Date.now()));
    node.style.setProperty('--fish-size', (.84+.16*Math.random()).toFixed(3));
    f.cruiseX = f.x;
    if (!start) {
      f.x = cruisePosition(f, f.depth);
      if (f.chatCount <= 1 && Date.now() - seenAt < 1000) f.x = .35 + .3 * f.cruiseX;
    }
    viewers.set(key, f);
    resize();
    return f;
  }
  function messageText(d) {
    const raw = String(d.comment || d.body || '').slice(0, 8000);
    // OneComme can send HTML emotes. Read only text from an inert fragment.
    const template = document.createElement('template');
    template.innerHTML = raw;
    const content = template.content;
    content.querySelectorAll('script,style').forEach(el => el.remove());
    content.querySelectorAll('img').forEach(el => el.replaceWith(el.alt || el.title || '〔表情〕'));
    content.querySelectorAll('br').forEach(el => el.replaceWith(' '));
    return content.textContent.trim() || (d.images?.length ? '〔圖片〕' : '');
  }
  function timestamp(value) {
    if (!value) return NaN;
    const n = Number(value);
    return Number.isFinite(n) ? (n < 1e12 ? n * 1000 : n) : Date.parse(value);
  }
  function identity(platform,id,name) {
    const prefix = platform === 'youtube' ? /^(yt-|youtube-)/i : platform === 'twitch' ? /^(tw-|twitch-)/i : /^$/;
    return platform + ':' + (id ? id.replace(prefix,'') : 'name:'+name);
  }
  function setHp(f, health) {
    if (!f || !Number.isFinite(health)) return;
    health = Math.max(0, Math.min(1,health));
    f.node.style.setProperty('--lost',(100*(1-health))+'%');
    // Clip across the opaque body inside the padded sprite frame.
    if (health > 0 && health < 1) f.node.style.setProperty('--lost',((9+65*(1-health))*1.25)+'%');
    if (!health && !f.dead) {
      const rect = f.node.getBoundingClientRect();
      f.frozen = { x:rect.x,y:rect.y,s:rect.width/136 };
      f.departure = null;
    }
    f.dead = !health;
    f.node.dataset.dead = String(f.dead);
    if (!f.dead) f.frozen = null;
  }
  function speak(d, start) {
    if (["raid","redirect"].includes(d?.event?.kind) || (d?.meta?.type === "system" && /^tw\.raid-/.test(d.id))) return;
    if (/^(?:!直播金幣登入|[!！]降落)\s/i.test(String(d?.comment || d?.body || '').trim())) return;
    if (!d || d._onecommeHistory || d._onecommeReplay || !(d.comment || d.body || d.images?.length)) return;
    const platform = String(d.service || 'unknown').toLowerCase();
    const name = String(d.displayName || d.name || '').trim();
    if (!name) return;
    const id = String(d.userId || '');
    const key = identity(platform,id,name);
    const time = timestamp(d.timestamp || d.createdAt);
    if (Date.now() - time > 30000) return;
    const messageId = d.id || (Number.isFinite(time) ? JSON.stringify([key, time, d.comment]) : null);
    if (messageId) {
      const receipt = JSON.stringify([platform, messageId]);
      if (seen.has(receipt)) return;
      seen.add(receipt);
      if (seen.size > 2048) seen.delete(seen.values().next().value);
    }
    const f = viewers.get(key) || makeFish(key, start);
    viewers.delete(key);
    viewers.set(key, f);
    f.label.textContent = name;
    f.platformTier = chatTier(d);
    dress(f);
    if (!preview) void resolveProfile(f, platform, id);
    const now = performance.now();
    const at = Date.now();
    if (at - f.lastSeen >= chatWindow) returnToMiddle(f, at);
    f.chatCount = Math.min(5, f.chatCount + 1);
    f.lastSeen = at;
    f.laneOffset = 0;
    f.node.style.removeProperty('opacity');
    if(water.hasAttribute('data-firework')){
      const spark=document.createElement('i');spark.className='chat-firework';f.node.append(spark);
      setTimeout(()=>spark.remove(),900);
    }
    const words = messageText(d);
    f.speech.firstElementChild.textContent = words;
    f.speech.hidden = !words;
    f.speechWidth = f.speech.offsetWidth;
    f.speechUntil = now + Math.min(7000, 3400 + words.length * 80);
    f.node.style.zIndex = words ? '1' : '';
    place(f);
    if (!frame) {
      lastFrame = now;
      frame = requestAnimationFrame(animate);
    }
  }
  let nextCrossing=performance.now()+4200;
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  function setSwimDepth(f, depth) {
    f.depth = depth;
    const layer = String(Math.round(depth));
    if (f.node.dataset.depth !== layer) f.node.dataset.depth = layer;
    f.node.style.setProperty('--swim-depth', depth.toFixed(4));
  }
  function returnToMiddle(f, at) {
    f.joined = at;
    f.chatCount = 0;
    f.crossing = null;
    f.laneOffset = 0;
    f.cruiseX = .35 + Math.random() * .3;
    f.node.style.removeProperty('opacity');
  }
  function activityDepth(f, clock) {
    const quiet = Math.max(0, clock - f.lastSeen);
    const swim = Math.min(1, (Math.min(clock, f.lastSeen + chatWindow) - f.joined) / (2 * chatWindow));
    const talk = Math.max(0, f.chatCount - 1) * .22;
    const fade = Math.max(0, Math.min(1, (idleLimit - quiet) / (idleLimit - chatWindow)));
    return Math.min(2, 1 + .58 * swim + talk + f.laneOffset) * fade;
  }
  function cruisePosition(f, depth) {
    // Keep a spread of horizontal slots within each band of the school.
    const bias = depth - 1;
    return .5 + .29 * bias + (f.cruiseX - .5) * (.8 - .43 * Math.abs(bias));
  }
  function startCrossing(now, clock) {
    if (now < nextCrossing || encounter.active || layoutKey || reduceMotion.matches) return;
    nextCrossing = now + 7000 + Math.random() * 6500;
    const available = [...viewers.values()].filter(f => !f.dead && !f.departure && !f.crossing &&
      clock - f.lastSeen < idleLimit - 2 * exitDuration);
    if (available.length < 2) return;
    const a = available[Math.floor(Math.random() * available.length)];
    const others = available.filter(f => f !== a);
    const nearby = others.filter(f => Math.abs(f.x - a.x) > .09 && Math.abs(f.x - a.x) < .65);
    const pool = nearby.length ? nearby : others;
    const b = pool[Math.floor(Math.random() * pool.length)];
    const duration = 5000 + 3000 * Math.random();
    a.laneOffset = b.laneOffset = 0;
    const first = activityDepth(a, clock), second = activityDepth(b, clock);
    // Similar swimmers can trade depth. A quiet fish never trades into the lead.
    if (Math.abs(first - second) < .3 && Math.min(first, second) >= 1) {
      const ahead = Math.abs(first - second) < .05 ? a.depth <= b.depth : first > second;
      a.laneOffset = ahead ? .55 : -.55;
      b.laneOffset = -a.laneOffset;
    }
    const right = Math.max(a.cruiseX, b.cruiseX), left = Math.min(a.cruiseX, b.cruiseX);
    const aLeads = activityDepth(a, clock) > activityDepth(b, clock);
    a.cruiseX = aLeads ? right : left;
    b.cruiseX = aLeads ? left : right;
    for (const [fish, partner, arc] of [[a, b, -1], [b, a, 1]]) {
      fish.crossing = { at: now, duration, x: fish.x, y: fish.y, toY: partner.y,
        fromDepth: fish.depth, arc };
    }
  }
  function animate(now) {
    const dt = Math.min(.08, (now - lastFrame) / 1000);
    lastFrame = now;
    const clock = Date.now();
    let removed = false;
    for (const [key, f] of viewers) {
      if (clock - f.lastSeen >= idleLimit) { removeFish(key); removed = true; }
    }
    if (removed) resize();
    playback(now);
    if (scale !== targetScale) {
      const delta = targetScale - scale;
      setScale(Math.abs(delta) < .0005 ? targetScale : scale + delta * Math.min(1, dt * 1.2));
    }
    startCrossing(now, clock);
    for (const f of viewers.values()) {
      if (f.crossing && (f.dead || encounter.active || layoutKey || f.departure || reduceMotion.matches)) {
        f.crossing = null;
      }
      if ((encounter.active || f.dead || reduceMotion.matches) && f.node.style.opacity) f.node.style.removeProperty('opacity');
      if (f.dead) { /* The corpse keeps its last position. */ } else if (encounter.active) {
        encounter.gather(f, dt);
      } else if (f.departure) {
        encounter.swimOut(f, now);
      } else if (clock - f.lastSeen >= idleLimit - exitDuration && !reduceMotion.matches) {
        const remaining = (idleLimit - (clock - f.lastSeen)) / exitDuration;
        f.node.style.opacity = String(Math.min(1, remaining * 2));
        f.x -= dt * .06;
      } else if(f.crossing){
        const c=f.crossing,t=Math.min(1,(now-c.at)/c.duration),ease=t*t*(3-2*t);
        const targetDepth = activityDepth(f, clock);
        f.x = c.x + (cruisePosition(f, targetDepth) - c.x) * ease;
        f.y=Math.max(0,Math.min(1,c.y+(c.toY-c.y)*ease+c.arc*.12*Math.sin(t*Math.PI)));
        setSwimDepth(f, c.fromDepth + (targetDepth - c.fromDepth) * ease);
        if (t === 1) f.crossing = null;
      } else {
        const boost = Math.max(0, 1 - (clock - f.lastSeen) / 1700);
        const targetDepth = activityDepth(f, clock);
        if (Math.abs(targetDepth - f.depth) > .001) {
          setSwimDepth(f, reduceMotion.matches ? targetDepth : f.depth + (targetDepth - f.depth) * Math.min(1, dt * 1.4));
        }
        // The camera travels with the school. Fish can gain on a neighbour
        // after speaking and settle back into their own patch of water.
        f.phase += dt * .75;
        const lead = (Math.sin(f.phase) * f.speed + boost * 32) * scale / Math.max(1, rangeX);
        const target = Math.max(0, Math.min(1, cruisePosition(f, f.depth) + lead));
        f.x += (target - f.x) * Math.min(1, dt * 2);
        f.y = Math.max(0, Math.min(1, f.y + Math.sin(f.phase) * 6 * dt * scale / Math.max(1, rangeY)));
      }
      if (!f.speech.hidden && now >= f.speechUntil) {
        f.speech.hidden = true;
        f.node.style.zIndex = '';
      }
      place(f);
    }
    if (encounter.active) encounter.fire(now, scale, (f,t) => {
      if (!f) return;
      setHp(f,t.health);
      if(sixPreview && t.enemy){
        const standing=[...viewers.values()].some(other=>other.role===f.role && !other.dead);
        const text=standing ? roleNames[f.role]+'排受擊' : '兩名'+roleNames[f.role]+'倒下';
        if(phase.textContent!==text)phase.textContent=text;
      }
      if (t.hit) {
        f.node.classList.add('struck');
        clearTimeout(f.flashTimer);
        f.flashTimer = setTimeout(() => f.node.classList.remove('struck'), 230);
      }
      if (t.damage > 0 || t.miss) {
        const label = document.createElement('span');
        label.className = t.damage > 0 ? 'impact damage' : 'impact miss';
        label.textContent = t.damage > 0 ? '−' + t.damage : 'MISS';
        f.node.append(label);
        setTimeout(() => label.remove(), 1000);
      }
    });
    drawJourney(now);
    frame = viewers.size || journey.speed || !chestPanel.hidden ? requestAnimationFrame(animate) : 0;
  }
  const count = [1, 10, 50].includes(Number(params.get('count'))) ? Number(params.get('count')) : 3;
  let practice = null, fetching = false, latest = null, liveRevision = 0;
  let nextDemo = performance.now()+4500;

  function syncRoster(rows, health = true) {
    let changed=false;
    const clock = Date.now();
    const reported = new Set(rows.map(r => r.key));
    for (const [key,f] of viewers) {
      if (!reported.has(key)) {
        delete f.node.dataset.firstIncense;
        delete f.node.dataset.parachute;
        f.node.removeAttribute('data-youtube-mod');
      }
    }
    for (const r of rows) {
      const seenAt = Math.min(clock, r.lastChat ?? r.seen ?? clock);
      if (clock - seenAt >= idleLimit) continue;
      let f = viewers.get(r.key);
      if (!f) {
        f = makeFish(r.key, undefined, seenAt, r);
        f.speech.hidden = true;
        f.label.textContent = r.name;
        f.platformTier = tierOf(r.tier) || (r.member ? 'C' : null);
        dress(f);
        void resolveProfile(f,r.platform,r.id);
      }
      if (f.role!==r.role) {f.role=r.role;f.node.dataset.role=r.role || "novice";changed=true;}
      if (seenAt - f.lastSeen >= chatWindow) returnToMiddle(f, seenAt);
      f.lastSeen = Math.max(f.lastSeen, seenAt);
      if (r.swimSince != null) {
        f.joined = Math.min(clock, r.swimSince);
        f.chatCount = r.chatCount;
      }
      if (health && encounter.enabled) setHp(f,r.health);
      f.node.toggleAttribute('data-youtube-mod', r.platform === 'youtube' && r.youtubeModerator === true);
      f.node.dataset.firstIncense = String(!!r.firstIncense);
      f.node.dataset.parachute=String(!!r.parachute);
      f.node.dataset.plate = r.style || "";
      f.node.dataset.skin = r.skin || "";
      f.node.dataset.head = r.head || "";
      f.node.dataset.title = r.title || "";
      f.node.querySelector(".fish-title").textContent = r.titleName || "";
      f.node.title = r.name + ' · Lv.'+r.level;
    }
    if (changed && encounter.active) resize();
    if (!frame && viewers.size) { lastFrame = performance.now(); frame = requestAnimationFrame(animate); }
  }
  const reward = document.getElementById('coin-reward');
  let hideReward;
  function showResult(text, wipedOut = false) {
    reward.textContent = text;
    reward.classList.toggle('wipe', wipedOut);
    reward.hidden = false;
    clearTimeout(hideReward);
    hideReward = setTimeout(() => { reward.hidden = true; }, 3200);
  }
  function begin(b) {
    reward.hidden = true;
    for(const [key,role] of Object.entries(b.roles || {})){
      const f=viewers.get(key);if(f){f.role=role;f.node.dataset.role=role;}
    }
    if(sixPreview)phase.textContent="魚群就位";
    encounter.start(performance.now(),b);
    resize();
  }
  function finish() {
    if (encounter.active) encounter.stop(performance.now());
    resize();
  }
  function volley(turns) {
    const now = performance.now();
    if (turns.some(t => t.enemy)) encounter.windUp(now);
    if (!encounter.opened && turns.some(t => !t.enemy)) {
      encounter.opened = true;
      const takingTurn = new Set(turns.filter(t => !t.enemy).map(t => t.key));
      for (const [key,f] of viewers) {
        if (!f.dead && !takingTurn.has(key)) encounter.attack(f,{visualOnly:true},performance.now());
      }
    }
    for (const t of turns) encounter.attack(viewers.get(t.key),t,now);
  }
  async function requestPractice() {
    if (journey.chest?.endsAt>Date.now() || !encounter.enabled || encounter.active || fetching || !viewers.size) return;
    fetching = true;
    const revision = liveRevision;
    try {
      let plan=sixPlan;
      if(!sixPreview){
        const r = await fetch('/api/chat/fish-practice?mode='+(preview ? count : 'live'),{signal:AbortSignal.timeout(12000)});
        if (!r.ok) return;
        plan = await r.json();
      }
      if (!plan || encounter.active || revision !== liveRevision) return;
      if (preview) for (const f of viewers.values()) {
        setHp(f,1);
        if(sixPreview)f.lastSeen=Date.now();
      }
      practice = {plan, index:0,start:performance.now()};
      begin(plan.battle);
    } catch { /* Retry at the next preview visit. */ }
    finally { fetching = false; nextDemo = performance.now()+12000; }
  }
  function playback(now) {
    if (!practice) {
      if (preview && encounter.enabled && !fetching && now >= nextDemo) void requestPractice();
      return;
    }
    const {plan,start} = practice;
    while (practice.index < plan.events.length && now-start >= plan.events[practice.index].ms)
      volley(plan.events[practice.index++].turns);
    if (practice.index === plan.events.length && now-start >= (plan.events.at(-1)?.ms || 0)+1400) {
      practice = null;
      finish();
      if (plan.wipedOut) showResult('全軍覆沒', true);
      if (latest) syncRoster(latest);
      nextDemo = now+(sixPreview ? 4500 : 12000);
    }
  }
  window.addEventListener('keydown', e => {
    if (e.code === 'KeyB' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) void requestPractice();
  });
  startTankActivities(params, data=>{
    pollState=data;
    if(!frame && (data || !chestPanel.hidden)){lastFrame=performance.now();frame=requestAnimationFrame(animate);}
  },()=>!noticeLayer.hidden || !!journey.chest && journey.chest.endsAt>Date.now() || !!journey.result && journey.result.until>Date.now());
  if (preview) {
    const previews=[
      ['donation','小浪花','送出斗內','NT$150','donation'],
      ['ecpay','星砂','透過綠界斗內','NT$1,000','donation'],
      ['raid','來訪主播','帶觀眾降落','32 人','raid'],
      ['member','小海苔','加入會員','','member'],
      ['bits','琥珀','送出小奇點','500 Bits','donation'],
      ['gift','小雪','贈送會員','','member'],
      ['anniversary','晚風','慶祝會員里程碑','','member']
    ];
    const selection=params.get('notices'), start=previews.findIndex(([style])=>style===selection);
    if(selection==='1' || start>=0){
      let index=Math.max(0,start);
      const demo=()=>{
        const [style,name,action,detail,kind]=previews[index++%previews.length],now=Date.now();
        if(style==='raid' && viewers.get('demo:2')){
          setRaidBoard([name]);
          const visitor=viewers.get('demo:2');
          visitor.label.textContent=name;visitor.node.dataset.parachute='true';
        }
        const avatar=style==='raid' || style==='member' ? '/static/app/favicon.png' : null;
        receiveNotices([{id:'demo-'+index,kind,name,action,detail,avatar,startsAt:now,endsAt:now+4500}],now);
      };
      setTimeout(demo,0);setInterval(demo,7000);
    }
    if(params.get('chest')==='1'){
      journey.chest={id:'preview',mark:3000,endsAt:Date.now()+30000,options:[{name:'順流加速'},{name:'留言煙火'},{name:'魚群星軌'}]};
      previewMetres=3000;
      const c=journey.chest;
      c.votes=[0,0,0];
      [0,2,1,0,1,1].forEach((lane,i)=>setTimeout(()=>{c.votes[lane]++;},2200+i*1450));
      setTimeout(()=>{
        journey.result={chest:c.id,winner:1,name:'留言煙火',until:Date.now()+4000};
        journey.effects={firework:Date.now()+180000};journey.chest=null;
      },30000);
    }
    startFishPreview({sixPreview, phase, params, count, viewers, speak, syncRoster, setRaidBoard,
      onSixReady(plan) { sixPlan = plan; nextDemo = performance.now()+1800; }});
  } else {
    const stream = new EventSource('/api/chat/overlay-stream?fish=1');
    stream.onmessage = ev => { try { speak(JSON.parse(ev.data)?.data); } catch {} };
    const listen = (event, fn) => stream.addEventListener(event,e => fn(JSON.parse(e.data)));
    listen('fish-notice', data=>receiveNotices(data.items,data.now));
    listen('fish-journey', receiveJourney);
    listen('fish-roster', rows => { latest = rows; syncRoster(rows,!encounter.active); });
    listen('fish-start', state => {
      if(state.notices)receiveNotices(state.notices,state.journey?.now,true);
      receiveJourney(state.journey);
      liveRevision++;
      practice = null;
      finish();
      latest = state.roster;
      syncRoster(latest);
      if (encounter.enabled && state.battle) begin(state.battle);
    });
    listen('fish-turn', ({id,turns}) => { if (encounter.active && encounter.battle.id === id) volley(turns); });
    listen('fish-reward', r => {
      if (!encounter.enabled || !encounter.active || encounter.battle.id !== r.id) return;
      showResult('勝利 ‧ 每人 +' + r.amount + ' 直播金幣');
    });
    listen('fish-end', state => {
      if(!state.finishedId)receiveNotices([],Date.now(),true);
      receiveJourney(state.journey);
      const wipedOut = state.wipedOut && encounter.active && encounter.battle.id === state.finishedId;
      liveRevision++; practice=null; finish(); latest=state.roster; syncRoster(latest);
      if (wipedOut) showResult('全軍覆沒', true);
      else if (!state.finishedId) reward.hidden = true;
    });
  }
})();
