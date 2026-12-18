// Music streams by region. Short combat samples share a mixer for overlapping hits.
const gameAudio = (() => {
  const root = "./assets/audio/";
  const storageKey = "little-otonashi-audio-v1";
  const levels = { music: 35, effects: 25 };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    for (const key of Object.keys(levels)) {
      if (Number.isInteger(saved?.[key]) && saved[key] >= 0 && saved[key] <= 100)
        levels[key] = saved[key];
    }
  } catch {}

  const music = new Audio();
  music.loop = true;
  music.preload = "none";
  music.volume = levels.music / 100;
  // Clip offsets trim the quiet lead-in of each existing sample. Transients
  // are [start Hz, end Hz, duration ms, gain, optional delay ms].
  const weapons = {
    unarmed:  {sample:"default", offset:.023, rate:1.25, gain:.49, impact:1.03,
      cast:[[155,72,58,.12]], hit:[[180,77,85,.26]]},
    // Free close attacks strike with the held object, without a cast or bowstring.
    bow_bash: {sample:"default", offset:.023, rate:1.13, gain:.43, impact:1.14,
      cast:[[273,111,71,.09]], hit:[[387,172,78,.21],[622,517,62,.06,7]]},
    staff_1h_bash:{sample:"mace", offset:.002, rate:1.37, gain:.24, impact:1.2,
      cast:[[339,149,67,.09]], hit:[[409,239,82,.19],[1180,822,52,.06,8]]},
    staff_2h_bash:{sample:"mace", offset:.002, rate:.97, gain:.28, impact:.83,
      cast:[[206,86,109,.13]], hit:[[286,117,134,.23],[515,411,115,.08,13]]},
    dice_bash:{sample:"default", offset:.023, rate:1.31, gain:.41, impact:1.19,
      cast:[[218,88,54,.10]], hit:[[213,89,73,.22],[798,519,33,.09,9]]},
    dagger:   {sample:"dagger", offset:.030, rate:1.18, gain:.68, impact:1.55,
      cast:[[880,300,38,.08]], hit:[[1730,940,37,.13],[2750,2200,24,.045,9]]},
    sword_1h: {sample:"sword_1h", offset:.124, rate:1.05, gain:1.14, impact:1.23,
      cast:[[515,205,84,.075]], hit:[[1130,990,125,.105],[2180,1940,86,.05]]},
    sword_2h: {sample:"sword_2h", offset:.063, rate:.89, gain:.97, impact:.89,
      cast:[[245,75,194,.13]], hit:[[270,90,129,.22],[670,540,220,.11,12]]},
    axe_1h:   {sample:"axe", offset:.043, rate:1.15, gain:.47, impact:1.08,
      cast:[[315,114,69,.09]], hit:[[610,175,49,.22],[303,130,73,.14,23]]},
    axe_2h:   {sample:"axe", offset:.043, rate:.82, gain:.41, impact:.77,
      cast:[[190,58,156,.14]], hit:[[387,84,122,.29],[228,75,111,.19,43]]},
    mace_1h:  {sample:"mace", offset:.002, rate:1.21, gain:.36, impact:.98,
      cast:[[220,93,77,.09]], hit:[[212,82,101,.27],[905,872,156,.074]]},
    mace_2h:  {sample:"mace", offset:.002, rate:.80, gain:.32, impact:.69,
      cast:[[135,51,178,.14]], hit:[[159,48,250,.35],[439,352,206,.12,19]]},
    bow:      {sample:"bow", offset:.025, rate:1, gain:.65, impact:1.36,
      cast:[[695,451,108,.10]], hit:[[995,204,31,.14],[271,173,78,.16,6]]},
    staff_1h: {sample:"staff", offset:0, rate:1.14, gain:.29, impact:1.14,
      cast:[[612,998,118,.115]], hit:[[996,998,171,.118],[1490,1494,124,.072,29]]},
    staff_2h: {sample:"staff", offset:0, rate:.79, gain:.25, impact:.81,
      cast:[[272,538,187,.14],[407,807,150,.07,44]], hit:[[392,392,251,.15],[595,587,214,.10,32],[798,784,160,.06,62]]},
    dice:     {sample:"default", offset:.023, rate:1.83, gain:.26, impact:1.69,
      cast:[[530,318,42,.16],[735,414,39,.14,43],[625,285,40,.10,78]],
      hit:[[862,539,53,.19],[589,351,45,.17,52],[993,664,36,.12,82]]},
  };
  let track, unlocked = false, context, mixer;
  const samples = new Map();
  const decoded = new Map();

  // Original 8-bar field-lord score. Render once per client; keep the area's
  // regular music cued so a transition never seeks or downloads a new track.
  let hunting="", lordScore, scoreAudio, scorePending;
  function makeLordScore(){
    const step=.23, rate=24000, render=new OfflineAudioContext(1,rate*step*64,rate);
    function note(start,semitone,length,vol,decay=4,drop=0){
      const hz=55*2**(semitone/12), t=start*step;
      const voice=render.createOscillator(),level=render.createGain();
      voice.type=drop?"sine":"triangle";
      voice.frequency.setValueAtTime(hz+drop,t);
      if(drop)voice.frequency.setTargetAtTime(hz,t,.026);
      level.gain.setValueAtTime(0,t);
      level.gain.linearRampToValueAtTime(vol,t+.005);
      level.gain.exponentialRampToValueAtTime(vol*Math.exp(-decay),t+length-.012);
      level.gain.linearRampToValueAtTime(0,t+length);
      voice.connect(level);
      level.connect(render.destination);
      voice.start(t);
      voice.stop(t+length);
    }
    [5,5,1,3,5,8,10,0].forEach((root,bar)=>{
      const start=bar*8,minor=[0,4,6].includes(bar);
      for(const i of [0,2,3,4,6]){
        note(start+i,root+(i===3?7:0),.34,.18);
        note(start+i,-2,.29,.25,6,112);
      }
      note(start,root+12,1.75,.07,2);
      note(start,root+19,1.75,.06,2);
      const arpeggio=[12,19,24,minor?27:28,31,24,19,24];
      arpeggio.forEach((n,i)=>note(start+i,root+n,.44,.056));
      [0,4,7].forEach((i,j)=>note(start+i,[29,36,41,39,41,36,34,32,29,41,44,48,53,51,49,48,43,44,46,44,41,40,36,40][bar*3+j],.88,.057,3));
    });
    return render.startRendering();
  }
  function huntMusic(phase) {
    // Only a live field lord may interrupt a region. Arena music is selected
    // separately, from the destination rather than the previous hunt's HUD.
    const next=phase==="boss" && room.zone && room.bossId==null && !room.tutorial ? "boss" : "";
    if(next===hunting)return;
    hunting=next;
    syncMusic();
  }
  function syncMusic() {
    if(hunting && context && levels.music && !scorePending && window.OfflineAudioContext){
      scorePending=true;
      makeLordScore().then(buffer=>{scoreAudio=buffer;syncMusic();}).catch(()=>{});
    }
    const battle=hunting==="boss" && unlocked && scoreAudio;
    if(battle && !lordScore){
      lordScore=context.createBufferSource();
      lordScore.buffer=scoreAudio;
      lordScore.loop=true;
      lordScore.volume=context.createGain();
      lordScore.connect(lordScore.volume);
      lordScore.volume.connect(context.destination);
      lordScore.start();
    }
    if(lordScore) {
      lordScore.volume.gain.setTargetAtTime(battle&&!document.hidden?levels.music/100:0,context.currentTime,.09);
      if(!battle){
        const score=lordScore;
        score.onended=()=>{score.disconnect();score.volume.disconnect();};
        score.stop(context.currentTime+.45);
        lordScore=null;
      }
    }
    music.volume=levels.music/100;
    if (battle || !unlocked || !track || !levels.music || document.hidden) {
      music.pause();
    } else if (music.paused) {
      music.play().catch(() => {});
    }
  }
  const regionTracks = {beginner:"beginner",normal:"normal",mid:"mid",ancient_city:"ancient"};
  function setZone(place,cleared=false) {
    // Tutorial rooms have no combat zone. The guild is already in town.
    const next = place.theme==="town" || place.facility ? "home"
      : place.tutorial ? "beginner"
      : place.bossId!=null && !cleared ? "daishi"
      : regionTracks[place.zone] || "home";
    if (track === next) return;
    track = next;
    music.src = next==="daishi" ? "/bgm/bgm-daishi.mp3" : root+"bgm/bgm-"+next+".m4a";
    syncMusic();
  }
  function loadSample(name) {
    if (!samples.has(name)) {
      const loading = fetch(root + (name.endsWith(".wav") ? name : name + ".mp3"))
        .then((r) => {
          if (!r.ok) throw new Error("Audio " + r.status);
          return r.arrayBuffer();
        })
        .then((data) => context.decodeAudioData(data))
        .then((buffer) => {
          decoded.set(name, buffer);
          return buffer;
        })
        .catch(() => { samples.delete(name); return null; });
      samples.set(name, loading);
    }
    return samples.get(name);
  }
  function unlock(event) {
    if (!event.isTrusted) return;
    unlocked = true;
    syncMusic();
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (!AudioEngine) return;
    if (!context) {
      context = new AudioEngine();
      syncMusic();
      mixer = context.createGain();
      mixer.gain.value = levels.effects / 100;
      mixer.connect(context.destination);
      for (const name of new Set(["default", "monster", ...Object.values(weapons).map(w=>w.sample)]))
        loadSample("hit/" + name);
      loadSample("drop");
      loadSample("pickup-pearl.wav");
      loadSample("jump-air.wav");
    }
    if (context.state !== "running") context.resume().catch(() => {});
  }
  for (const event of ["pointerdown", "pointerup", "keydown", "gamepadconnected"])
    window.addEventListener(event, unlock, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => {
    syncMusic();
    if (mixer) mixer.gain.value = document.hidden ? 0 : levels.effects / 100;
  });

  async function effect(name, strength = 1) {
    if (!context || !levels.effects || document.hidden) return;
    const started = performance.now();
    const buffer = await loadSample(name);
    if (!buffer || context.state !== "running" || !levels.effects ||
        document.hidden || performance.now() - started > 250) return;
    playBuffer(buffer, strength);
  }
  function playBuffer(buffer, strength, rate=1, offset=0) {
    const voice = context.createBufferSource();
    const gain = context.createGain();
    voice.buffer = buffer;
    voice.playbackRate.value = rate;
    gain.gain.value = strength;
    voice.connect(gain);
    gain.connect(mixer);
    voice.onended = () => { voice.disconnect(); gain.disconnect(); };
    voice.start(context.currentTime,offset);
  }
  function transient([from,to,ms,level,delay=0],pitch,weight) {
    const start=context.currentTime+delay/1000,end=start+ms/1000;
    const voice=context.createOscillator(),gain=context.createGain();
    voice.type="triangle";
    voice.frequency.setValueAtTime(from*pitch,start);
    voice.frequency.exponentialRampToValueAtTime(to*pitch,end);
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(level*weight,start+.002);
    gain.gain.exponentialRampToValueAtTime(.0001,end);
    voice.connect(gain);
    gain.connect(mixer);
    voice.onended=()=>{voice.disconnect();gain.disconnect();};
    voice.start(start);voice.stop(end);
  }
  function weaponSound(type,role,hit,critical) {
    if (!context || !levels.effects || document.hidden) return;
    const w=weapons[type]||weapons.unarmed;
    const name=hit?"hit/monster":"hit/"+w.sample;
    const pitch=role==="attack2" ? .86 : role==="attack1" ? 1.09 : 1;
    const buffer=decoded.get(name);
    if(buffer)playBuffer(buffer,hit ? .30 : w.gain,(hit?w.impact:w.rate)*pitch,hit ? .023 : w.offset);
    else loadSample(name);
    // This layer starts on the triggering frame, including before decoding.
    for(const note of hit?w.hit:w.cast)transient(note,pitch,buffer?1:1.65);
    if(hit && critical)transient([1820,1380,92,.08,14],pitch,1);
  }
  function weaponAttack(type,role) {
    weaponSound(type,role,false,false);
  }
  function weaponHit(type,role,critical,strong) {
    weaponSound(type,role,true,critical);
    if(strong && context && levels.effects && !document.hidden)
      transient([136,48,105,.14],1,1);
  }
  function drink() {
    if (!context || !levels.effects || document.hidden) return;
    // Two short liquid glugs, playable on the first input without a download.
    for (const [delay, pitch] of [[0, 420], [0.095, 580]]) {
      const t = context.currentTime + delay;
      const voice = context.createOscillator(), gain = context.createGain();
      voice.type = "sine";
      voice.frequency.setValueAtTime(pitch * .55, t);
      voice.frequency.exponentialRampToValueAtTime(pitch, t + .035);
      voice.frequency.exponentialRampToValueAtTime(pitch * .44, t + .085);
      gain.gain.setValueAtTime(.001, t);
      gain.gain.exponentialRampToValueAtTime(.42, t + .015);
      gain.gain.exponentialRampToValueAtTime(.001, t + .09);
      voice.connect(gain);
      gain.connect(mixer);
      voice.onended = () => { voice.disconnect(); gain.disconnect(); };
      voice.start(t);
      voice.stop(t + .095);
    }
  }
  // Note, onset and duration in milliseconds. The short upper partial gives
  // each attack a bell-like glint without masking the rest of the mix.
  const phrases={
    danger:[[110,0,630],[165,0,650],[220,0,650],[110,450,680],[165,450,700],[220,450,740],[147,900,1500],[220,920,1500],[294,940,1500]],
    omen:[[147,0,850],[220,160,950],[294,290,1150]],
    flip:[[622,0,160],[830,95,175],[1245,190,260]],
    chant:[[494,0,105],[740,63,130],[988,122,125]],
    lesson:[[660,0,520],[830,165,540],[988,330,550],[1320,510,880]],
    eclipse:[[98,0,1200],[147,80,940],[196,390,980],[294,660,850]],
    lootUncommon:[[784,0,165],[1175,91,300]],
    lootRare:[[880,0,185],[1109,80,230],[1319,157,290],[1760,242,440]],
    lootCard:[[523,0,330],[784,87,340],[988,175,340],[1175,265,500],[1568,365,680],[1047,368,610]],
    rare:[[988,0,225],[1480,72,270],[1976,138,410]],
    chest:[[330,0,175],[494,54,185],[659,111,220],[831,166,270],[988,229,420]],
    level:[[523,0,200],[659,80,200],[784,160,230],[1047,250,320],[988,380,210],[1319,460,650],[1047,462,525]],
  };
  const lastChime=new Map();
  function chime(kind){
    if(!context || !levels.effects || document.hidden || !Object.hasOwn(phrases,kind))return;
    const now=context.currentTime;
    if(now-(lastChime.get(kind)??-1)<.15)return;
    lastChime.set(kind,now);
    for(const [hz,start,length] of phrases[kind]){
      transient([hz,hz,length,.23,start],1,1);
      transient([hz*2.005,hz*2,length*.45,.065,start+2],1,1);
    }
  }
  function setLevel(key, value) {
    levels[key] = value;
    music.volume = levels.music / 100;
    if (mixer) mixer.gain.value = document.hidden ? 0 : levels.effects / 100;
    syncMusic();
    try { localStorage.setItem(storageKey, JSON.stringify(levels)); } catch {}
  }
  return { setZone, huntMusic, effect, weaponAttack, weaponHit, drink, chime, levels, setLevel };
})();
