// One instance per combatant, shared by the window and deterministic expedition
// replay. Timers are in simulation seconds. The renderer never advances state.
globalThis.createTalentCombat = function createTalentCombat(env) {
  const client = !env;
  const w = env || {
    get time(){return time}, get p(){return p}, get hero(){return hero},
    get mobs(){return mobs}, get playerMaxHp(){return playerMaxHp}, get playerMaxMp(){return playerMaxMp},
    activeTalentPath:()=>activeTalentPath(),stats:()=>stats(),
    random:()=>Math.random(),now:()=>Date.now(),equippedFamily:()=>equippedFamily(),
    restoreVital:(...args)=>restoreVital(...args),
    applyEnemyControl:(...args)=>applyEnemyControl(...args),
    harmMob:(...args)=>harmMob(...args),
    cooldown(key,n){if(jobTimers.has(key))jobTimers.set(key,Math.max(time,jobTimers.get(key)-n))},
    team(){
      if(typeof partyState==="undefined" || !partyState.members?.length || guildTrialActive())return [];
      const team=[],now=performance.now();
      for(const member of partyState.members){
        if(member.self || member.room!==roomId)continue;
        const peer=peers.get(member.key);
        if(peer?.talent && !peer.down && now-peer.start<2000)team.push({...peer,key:member.key});
      }
      return team;
    }
  };
  const actor=()=>w.p||w.hero, hp=()=>w.playerMaxHp||w.hero.maxHp||1, mp=()=>w.playerMaxMp||w.hero.maxMp||1;
  const percent=()=>w.hero.hp/hp();
  const now=()=>w.now?.()??Math.round(w.time*1000);
  const random=()=>w.random();
  const family=()=>w.equippedFamily?.()||w.hero.sheet;
  const atk=()=>{const s=w.stats();return s.atk??s.attack??1};
  const live=m=>!!m && m.hp>0 && !m.finale;
  const boss=m=>!!(m.type?.boss||m.lord||m.arenaHp);
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const cap=(v,max)=>Math.max(0,Math.min(max,v));
  const point=m=>({x:m.x,y:m.y});
  const playerAlive=()=>!w.hero.downed&&w.hero.hp>0;
  const stronghold=86,partyRange=180;
  // These deadlines survive entering another room and changing equipment.
  const cd=new Map(), receipts=new Map();
  const wait=k=>Math.max(0,(cd.get(k)??-Infinity)-w.time);
  const claim=(k,seconds)=>{
    if(wait(k))return false;
    cd.set(k,w.time+seconds);return true;
  };
  let key="",lv=0,s={},events=[],fx=[],marks=new Map(),actions=new WeakMap(),remote=null;
  const next=(k,n)=>{s[k]=w.time+n};
  const active=k=>s[k]>w.time;
  const left=k=>Math.max(0,(s[k]||0)-w.time);
  const restore=(type,n)=>{if(n>0&&playerAlive())w.restoreVital(type,Math.max(1,Math.round(n)),type==="hp"?hp():mp())};
  const clear=()=>{
    s={stacks:0,mana:0,shield:0,travel:0,sigils:[],rolls:0,face:0,notes:0,
      power:0,guard:0,haste:0,teamMarks:new Set(),x:actor().x,y:actor().y};
    events=[];fx=[];marks.clear();actions=new WeakMap();remote=null;
  };
  function sync(){
    const path=w.activeTalentPath();
    const k=path?.level>=5?path.key:"";
    if(k!==key||s.stacks===undefined){key=k;clear()}
    lv=path?.level??0;
    return key;
  }
  function reset(){key="";lv=0;clear()}
  const stack=(max,n=1)=>s.stacks=cap(s.stacks+n,max);
  function effect(kind,at,color,radius=24,dir=1,life=.38){
    fx.push({kind,...point(at),color,radius,dir,life,start:w.time});
    if(fx.length>24)fx.shift();
  }
  const chest=m=>({x:m.x,y:m.y-(m.h??32)*.48});
  const shieldFx=()=>effect("guard",chest(actor()),"#80f4f1",25);
  function shield(amount,limit){
    s.shield=cap(s.shield+amount,Math.max(1,Math.round(hp()*limit)));shieldFx();
  }
  function mark(m){
    if(!marks.has(m))marks.set(m,{ice:0,notes:0});
    return marks.get(m);
  }
  function inRange(at,radius){
    return w.mobs.filter(m=>live(m)&&distance(at,m)<=radius+(m.bodyRadius||0));
  }
  function delay(seconds,fn){events.push({at:w.time+seconds,fn})}
  // Run secondary hits after the parent has resolved, without triggering a
  // second basic attack, status roll or SP proc. Never collect damage twice.
  function extra(m,n,flags){
    if(!live(m)||n<=0||!playerAlive())return;
    if(client && typeof cloudExpedition!=="undefined"&&cloudExpedition)return;
    w.harmMob(m,Math.max(1,Math.round(n)),false,null,null,family(),flags,"techniqueShot");
  }
  function nova(at,radius,damage,color,seconds=.06,skip=null,kind="burst"){
    const where=point(at);
    delay(seconds,()=>{
      effect(kind,chest(where),color,radius);
      for(const m of inRange(where,radius))if(m!==skip)extra(m,damage);
    });
  }
  function control(m,status,duration,flags){
    const r=mark(m);
    if(boss(m)){
      if(r.immune>w.time)return;
      duration=Math.min(.5,duration);r.immune=w.time+8;
    }
    if(client)w.applyEnemyControl(m,status,duration);
    flags[status]=Math.max(flags[status]||0,duration);
  }
  function addBleed(m){
    const r=mark(m);
    r.bleed=5;r.dot=Math.max(1,Math.round(atk()*.2));
    if(!(r.tick>w.time))r.tick=w.time+1;
    effect("slash",chest(m),"#ff634f");
  }
  function cleanse(){
    const a=actor();
    if(a.stun>w.time)a.stun=0;
    else if(a.bleed?.left)a.bleed=null;
    else if(a.slow>w.time)a.slow=0;
    else return;
    effect("heal",chest(a),"#fff899",32);
  }
  function shift(){if(sync()==="rogue_a"&&lv>=10)next("ambush",2)}
  function cast(sk){
    const k=sync();if(!k||!playerAlive())return;
    const id=typeof sk==="string"?sk:sk.key;
    switch(k){
      case "warrior_b":
        if(id==="warrior_death_will"&&lv>=20&&claim("deathWill",45)){
          next("undying",4);effect("guard",chest(actor()),"#ff692c",28);
        }
        break;
      case "dwarf_warrior_a":
        if(id==="dwarf_iron_wall"&&lv>=15)
          next("wall",sk.procEffects?.find(e=>e.key==="damage_reduction")?.params.duration?.value||5);
        break;
      case "rogue_a":if(id==="rogue_shadow_step")shift();break;
      case "tactician_a":
        if(id==="tactician_command"&&s.stacks===5&&lv>=15)next("command",5);
        break;
      case "healer_a":
        if(id==="healer_divine_shield"&&lv>=15){cleanse();s.cleanse=now();next("cleanseFor",1)}
        break;
      case "healer_b":
        if(id==="healer_holy_light"||id==="healer_divine_shield")stack(5);
        break;
      case "barrier_mage_a":
        if(id==="barrier_mage_ward"){
          s.ward=point(actor());s.extended=0;next("wardFor",8);
          effect("guard",s.ward,"#6acdfa",stronghold);
        }
        break;
      case "archer_b":if(id==="archer_retreat"&&lv>=15)stack(5,3);break;
      case "bard_a":
        if(!active("music")||s.lastSong===id){
          s.stacks=0;s.songStart=w.time;s.lastSong=null;
        }
        if(s.lastSong!==id)stack(5);
        s.lastSong=id;next("music",6);
        if(id==="bard_battle_anthem"&&s.stacks===5&&lv>=15)next("anthem",5);
        break;
      case "gambler_b":
        if(id==="gambler_loaded_dice"&&lv>=15&&s.face>=4)s.saved=s.face;
        break;
    }
  }
  function spendMp(n){
    if(sync()!=="mage_a"||!(n>0)||s.stacks>=3)return;
    s.mana+=n;
    stack(3,Math.floor(s.mana/10));s.mana=s.stacks===3?0:s.mana%10;
  }
  function roll(face){
    if(!face||sync()!=="gambler_b")return face;
    if(lv>=20&&++s.rolls%6===0)face=6;
    else if(s.saved){face=s.saved;s.saved=0}
    else if(lv>=10&&s.stacks>=2){face=4+Math.floor(random()*3);s.stacks=0}
    if(face<=2)stack(2);
    s.face=face;
    return face;
  }
  function defend(m,kind){
    const k=sync();if(!k)return;
    if(k==="rogue_b"){
      const a=actor();
      if(kind==="dodge"&&lv>=15){s.shadow={...point(a),dir:a.dir};next("shadowFor",2)}
      const power=atk();
      delay(0,()=>{
        if(!live(m))return;
        extra(m,power*.65);effect("slash",chest(m),"#ba9bfd");
        if(lv>=10)next("counter",3);
      });
      if(lv>=20&&stack(3)===3){
        s.stacks=0;
        for(let i=0;i<3;i++)nova(a,60,power*.5,"#d9a3ff",i*.09,null,"slash");
      }
    }
    if(kind!=="block")return;
    if(k==="swordsman_a"){
      s.riposte=true;
      if(lv>=15&&claim("recovery",3))restore("hp",hp()*.03);
    }
    if(k==="warrior_a"&&lv>=10)for(const enemy of inRange(actor(),64))addBleed(enemy);
    if(k==="dwarf_warrior_a"&&lv>=10)s.bash=true;
    if(k==="healer_b")stack(5);
    if(k==="tactician_a")stack(5);
    if(k==="barrier_mage_a"&&lv>=15&&active("wardFor")&&s.extended<3&&distance(actor(),s.ward)<=stronghold){
      s.wardFor++;s.extended++;shieldFx();
    }
  }
  function healed(n){
    if(n>0&&sync()==="healer_a"&&playerAlive())shield(n*.20,lv>=10?.15:.10);
  }
  function steady(){return remote?!!remote.data.steady:sync()==="dwarf_warrior_a"&&lv>=15&&active("wall")}
  function intercept(shot){
    if(!shot||!["arrow","spell"].includes(shot.kind)||shot.owner?.finale)return false;
    sync();
    if(!s.mirror||!claim("mirror",3))return false;
    shieldFx();return true;
  }
  function absorb(damage,m,kind){
    sync();
    if(!playerAlive()||!(damage>0))return damage;
    if(intercept({kind,owner:m}))return 0;
    const r=marks.get(m);
    if(key==="bard_b"&&lv>=10&&r?.notes>0)damage*=1-r.notes*.03;
    if(active("fortify"))damage*=.8;
    damage=Math.max(1,Math.round(damage*(1-s.guard/100)));
    if(key==="dwarf_warrior_a"&&lv>=20&&damage>=w.hero.hp+s.shield&&claim("fortress",60))
      shield(Math.round(hp()*.30),.30);
    if(s.shield>0){
      const used=Math.min(damage,Math.floor(s.shield));s.shield-=used;damage-=used;
      if(used)shieldFx();
    }
    return active("undying")?Math.min(damage,Math.max(0,w.hero.hp-1)):damage;
  }
  function applyStats(s0){
    sync();
    const a=s0.atk!=null?"atk":"attack";
    if(key==="dwarf_warrior_a")s0[a]+=Math.round((s0.def||0)*.25);
    if(key==="swordsman_a"&&active("block"))s0.blockChance=Math.min(95,(s0.blockChance||0)+12);
    const low=key==="warrior_b"&&lv>=15&&percent()<.30;
    const focused=key==="archer_a"&&lv>=10&&s.still>=1;
    if(low||focused||active("ambush")||s.lucky)
      s0.crit=cap((s0.crit||0)+(low||focused?.15:.20),1);
    return s0;
  }
  function speed(){
    if(remote)return remote.data.speed??1;
    sync();
    const extra=key==="archer_b"&&lv>=10?s.stacks*4:
      active("counter")||key==="warrior_b"&&lv>=10&&percent()<.5?15:0;
    return 1+Math.max(extra,s.haste)/100;
  }
  function ignore(m){
    return sync()==="tactician_b"&&lv>=10&&s.mark===m&&active("weakness")?15:0;
  }
  function slow(m){
    const r=marks.get(m);
    if(key==="mage_b"&&lv>=10&&r?.thaw>w.time)return 1-.10*r.ice;
    if(key==="barrier_mage_b"&&lv>=10&&s.sigils.some(g=>distance(g,m)<=45))return .75;
    return 1;
  }
  function decoy(m){
    return key==="rogue_b"&&active("shadowFor")&&!boss(m)&&distance(m,s.shadow)<160?s.shadow:null;
  }
  // The same activation is shared by contacts, projectiles and chain beats.
  // Per-target debuffs are independent. Resource generation is once per cast.
  function hit(m,damage,critical,strike={},weapon,flags,skill){
    const k=sync();
    if(!(damage>0)||!live(m)||!playerAlive())return {damage,flags};
    if(!k&&!s.power&&!s.teamMarks.size)return {damage,flags};
    const a=actor(),action=strike.action&&typeof strike.action==="object"?strike.action:strike;
    let use=actions.get(action);
    const first=!use;
    if(first){
      use={stacks:s.stacks,seen:new Set(),power:s.power};
      actions.set(action,use);
    }
    const touch=!use.seen.has(m);use.seen.add(m);
    const r=(k==="warrior_a"||k==="mage_b"||k==="bard_b"||k==="tactician_b")?mark(m):null,dir=strike.dir||a.dir||1;
    let factor=1+use.power/100,flat=0;
    if(s.teamMarks.has(m.serial)||s.mark===m&&active("weakness")&&lv>=20)factor*=1.08;
    switch(k){
      case "swordsman_a":
        if(skill==="swordsman_armor_rend"&&lv>=10)next("block",3);
        if(first&&s.riposte){
          s.riposte=false;use.counter=true;
          if(lv>=20){
            next("fortify",2);nova(a,59,atk()*.75,"#85e2ff",.05,null,"guard");
          }
        }
        if(use.counter)factor*=1.5;
        break;
      case "swordsman_b":
        if(lv>=10)factor*=1+use.stacks*.03;
        if(!first)break;
        if(lv>=15&&skill==="swordsman_crescent"&&s.stacks===5){
          s.stacks=0;
          const origin=point(a),reach=lv>=20?144:80,power=atk()*(lv>=20?1.5:.8);
          effect("wave",chest(origin),"#84f9ff",reach,dir,.3);
          for(const t of w.mobs){
            const x=(t.x-origin.x)*dir;
            if(live(t)&&x>=-(t.bodyRadius||0)&&x<=reach+(t.bodyRadius||0)&&Math.abs(t.y-origin.y)<36)
              delay(.04+.22*cap(x/reach,1),()=>extra(t,power));
          }
        }else stack(5);
        break;
      case "warrior_a":
        if(!touch)break;
        if(r.bleed>0){
          if(lv>=15&&claim("leech",1))restore("hp",hp()*.01);
          if(lv>=20&&skill==="warrior_cleave"){
            const amount=r.dot*r.bleed;r.bleed=0;
            flat+=amount;
            nova(m,54,amount,"#ff5356",.05,m,"slash");
          }
        }
        if(random()<.25)addBleed(m);
        break;
      case "warrior_b":
        factor*=1+Math.floor((1-percent())*10+1e-8)*.04;
        break;
      case "dwarf_warrior_a":
        if(lv>=10&&(skill==="dwarf_quake_strike"||skill==="dwarflord_quake_strike")){
          if(first&&s.bash){s.bash=false;use.stun=true}
          if(touch&&use.stun&&!boss(m))control(m,"stun",1.5,flags??={});
        }
        break;
      case "dwarf_warrior_b":
        if(lv>=10&&(skill||strike.role))factor*=1+use.stacks*.05;
        if(!first)break;
        if(lv>=15&&skill==="dwarf_anvil"&&s.stacks===4){
          s.stacks=0;
          const origin=point(a),power=atk();
          for(const after of (lv>=20?[0,.5]:[0])){
            delay(.05+after,()=>{
              effect("quake",origin,after?"#ffe69d":"#ff9c38",108);
              for(const t of inRange(origin,108))if(Math.abs(t.y-origin.y)<24)extra(t,power*(after?.6:1));
            });
          }
        }else stack(4);
        break;
      case "rogue_a":{
        const back=(a.x-m.x)*(m.dir||-dir)<0;
        if(back)factor*=1.25;
        if(skill==="rogue_backstab"){
          if(lv>=15&&critical&&claim("backCD",1))w.cooldown?.("rogue_shadow_step",1);
          if(back&&lv>=20&&claim("follow",3)){
            const amount=damage*factor*.6;
            delay(.12,()=>{if(live(m)){effect("slash",chest(m),"#ff9cdb");extra(m,amount)}});
          }
        }
        break;
      }
      case "tactician_a":if(first)stack(5);break;
      case "tactician_b":
        if(touch&&s.mark===m&&active("weakness")&&lv>=15&&skill==="tactician_formation_break"){
          s.mark=null;s.weakness=0;flat+=atk();effect("focus",chest(m),"#ffc472");
        }
        if(first){
          if(s.victim!==m){s.victim=m;s.stacks=0}
          if(stack(3)===3){
            s.stacks=0;s.mark=m;next("weakness",6);
            effect("focus",chest(m),"#ffe780");
          }
        }
        break;
      case "mage_a":
        if(strike.projectile||skill||strike.role){
          if(lv>=10)factor*=1+.06*use.stacks;
          if(first&&lv>=15&&skill==="mage_mana_burst"&&use.stacks===3){
            s.stacks=0;
            nova(m,lv>=20?48:32,damage*factor*(lv>=20?.8:.6),"#ff8739",.22);
          }
        }
        break;
      case "mage_b":
        if(!touch)break;
        if(lv>=20&&m.freeze>w.time&&!r.shattered){
          r.shattered=true;
          nova(m,48,atk(),"#88edff",.08,null,"ice");
        }
        if(!(strike.projectile||skill||strike.role))break;
        r.ice=cap((r.thaw>w.time?r.ice:0)+1,4);
        r.thaw=w.time+5;
        if(lv>=15&&r.ice===4&&!boss(m)&&!(m.freeze>w.time)){
          r.shattered=false;r.ice=0;
          control(m,"freeze",1.5,flags??={});effect("ice",chest(m),"#93f3ff");
        }
        break;
      case "healer_b":
        if(skill==="healer_holy_light"&&lv>=10)factor*=1+use.stacks*.05;
        if(first&&skill==="healer_judgment"&&lv>=15&&s.stacks){
          use.holy=s.stacks;s.stacks=0;
          if(lv>=20&&use.holy===5){
            nova(m,55,atk(),"#ffe485",.18,null,"heal");
            s.heal=now();s.healAt=point(m);next("healFor",1);
            if(distance(m,a)<=partyRange)restore("hp",hp()*.10);
          }
        }
        if(use.holy)flat+=atk()*.25*use.holy;
        break;
      case "barrier_mage_b":
        if(!first||!skill)break;
        if(skill==="barrier_mage_reflect"&&lv>=15&&s.sigils.length){
          const runes=s.sigils.splice(0),power=atk();
          for(const [i,g] of runes.entries())nova(g,45,power*.8,"#ee8efe",.06*(i+1),null,"sigil");
          if(lv>=20&&runes.length===3)nova(m,85,power*1.8,"#a27aff",.28,null,"sigil");
        }else{
          if(s.sigils.length===3)s.sigils.shift();
          s.sigils.push({...point(m),until:w.time+12});
          effect("sigil",point(m),"#cb9fff",45);
        }
        break;
      case "archer_a":{
        if(!skill&&!strike.projectile&&!strike.role)break;
        const range=Math.abs((strike.launchX??a.x)-m.x);
        factor*=1+.25*cap(range/300,1);
        if(range>=160){
          if(skill==="archer_pierce_arrow"&&lv>=15)factor*=1.30;
          if(lv>=20&&!use.precise){
            use.precise=true;
            if(stack(4)===4){
              s.stacks=0;
              const power=atk()*1.8;
              effect("arrow",chest(a),"#ffeaa2",range,dir,.18);
              delay(.15,()=>{if(live(m)){extra(m,power);effect("focus",chest(m),"#fff1b3")}});
            }
          }
        }
        break;
      }
      case "archer_b":
        if(first&&lv>=20&&s.stacks===5&&(skill==="archer_blast_arrow"||(!skill&&strike.projectile&&!strike.role))){
          s.stacks=0;
          const amount=damage*factor*.45,range=Math.abs(a.x-m.x);
          for(const after of [.08,.17]){
            delay(after,()=>{
              if(!live(m))return;
              effect("arrow",chest(a),"#83ffbc",range,dir,.16);
              delay(.13,()=>extra(m,amount));
            });
          }
        }
        break;
      case "bard_b":
        if(!touch)break;
        if(lv>=15&&skill==="bard_crescendo"&&r.notes){
          const notes=r.notes;r.notes=0;
          flat+=atk()*.30*notes;
          effect("notes",chest(m),"#ff8fed",45);
          if(lv>=20&&notes===5){
            const origin=point(m);
            delay(.1,()=>{
              for(const t of inRange(origin,68))if(t!==m){
                const other=mark(t);other.notes=cap(other.notes+2,5);
                effect("notes",chest(t),"#cd8bf7",20);
              }
            });
          }
        }else r.notes=cap(r.notes+1,5);
        break;
      case "gambler_a":
        if(!strike.face){if(first)s.lucky=false;break}
        if(strike.face===6)factor*=1.5;
        if(strike.face===1)factor*=.5;
        if(lv>=15)factor*=1+use.stacks*.10;
        if(first){
          const face=strike.face;
          if(lv>=20&&s.face===6&&face===6){
            const power=atk();
            for(const t of [.1,.28,.46])nova(m,72,power,"#ffda63",t,null,"jackpot");
          }
          s.face=face;
          if(lv>=10)s.lucky=face>=5;
          if(lv>=15){if(face>=5)stack(3);else s.stacks=0}
        }
        break;
    }
    return {damage:Math.max(1,Math.round(damage*factor+flat)),flags};
  }
  function aura(){
    if(remote)return remote.data.aura;
    if(!sync()||!playerAlive())return null;
    const v={path:key,level:lv};
    switch(key){
      case "tactician_a":
        if(lv>=10&&s.stacks)v.power=s.stacks*2;
        if(active("command")){v.haste=10;if(lv>=20)v.guard=12}
        break;
      case "tactician_b":
        if(lv>=20&&active("weakness")&&live(s.mark))v.mark=s.mark.serial;
        break;
      case "bard_a":
        if(!active("music"))return null;
        if(lv>=10&&s.stacks)v.haste=s.stacks*2;
        if(active("anthem"))v.power=10;
        if(lv>=20&&w.time-s.songStart>=15)v.mana=1;
        break;
      case "healer_a":
        if(active("cleanseFor"))v.cleanse=s.cleanse;
        if(lv>=20)v.emergency=1;
        break;
      case "healer_b":
        if(active("healFor"))Object.assign(v,{heal:s.heal,healX:s.healAt.x,healY:s.healAt.y});
        break;
      case "barrier_mage_a":
        if(lv>=10&&active("wardFor"))Object.assign(v,{guard:10,wardX:s.ward.x,wardY:s.ward.y,wardTTL:left("wardFor")});
        break;
      default:return null;
    }
    return v;
  }
  // Signals are one-time receipts. Continuous party effects are maxima, not
  // sums. The same radius applies when the casting player is alone.
  function buffs(){
    s.power=s.haste=s.guard=0;s.mirror=false;
    s.teamMarks.clear();
    let emergency=false,mana=false;
    function pulse(other,origin,v){
      if(!v)return;
      const a=actor(),near=distance(origin,a)<=partyRange;
      if(v.path==="barrier_mage_a"){
        if(v.wardTTL>0&&distance({x:v.wardX,y:v.wardY},a)<=stronghold){
          s.guard=Math.max(s.guard,10);
          if(v.level>=20)s.mirror=true;
        }
        return;
      }
      if(other!=null){
        for(const k of ["heal","cleanse"]){
          if(!v[k])continue;
          const receipt=other+"/"+k,t=receipts.get(receipt);
          if(t&&v[k]<=t)continue;
          receipts.set(receipt,v[k]);
          if(k==="cleanse"&&near&&claim("cured",.5))cleanse();
          if(k==="heal"&&distance(a,{x:v.healX,y:v.healY})<=partyRange&&claim("sanctified",.5))
            restore("hp",hp()*.10);
        }
      }
      if(!near)return;
      if(v.power)s.power=Math.max(s.power,cap(v.power,10));
      if(v.haste)s.haste=Math.max(s.haste,cap(v.haste,10));
      if(v.guard)s.guard=Math.max(s.guard,cap(v.guard,12));
      if(other!=null&&v.mark!=null)s.teamMarks.add(v.mark);
      if(v.emergency)emergency=true;
      if(v.mana)mana=true;
    }
    if(key)pulse(null,actor(),aura());
    for(const peer of w.team?.()||[])pulse(peer.key,peer,peer.talent);
    if(emergency&&percent()<.30&&claim("emergency",30)){
      restore("hp",hp()*.20);effect("heal",chest(actor()),"#fcf4a7",34);
    }
    if(mana&&claim("songMana",3))restore("mp",mp()*.02);
  }
  function tick(dt){
    sync();
    if(!playerAlive()){
      if(!s.dead){clear();s.dead=true}
      return;
    }
    s.dead=false;
    const a=actor();
    if(key==="archer_a"||key==="archer_b"){
      const movement=Math.abs(a.x-s.x);
      if(key==="archer_a")s.still=movement<.001&&Math.abs(a.y-s.y)<.001?(s.still||0)+dt:0;
      else if(movement<60&&!(a.hitTime>0)){
        s.travel+=movement;
        const earned=Math.floor(s.travel/60);
        if(earned>0){s.travel-=earned*60;stack(5,earned)}
      }
      s.x=a.x;s.y=a.y;
    }
    if(key==="bard_a"&&!active("music"))s.stacks=0;
    if(s.victim&&!live(s.victim)){s.victim=null;s.stacks=0}
    if(s.sigils.length)s.sigils=s.sigils.filter(g=>g.until>w.time);
    for(const [m,r] of marks){
      if(!live(m)||!w.mobs.includes(m)){marks.delete(m);continue}
      if(r.ice&&r.thaw<=w.time)r.ice=0;
      if(r.bleed&&r.tick<=w.time){
        r.bleed--;r.tick++;extra(m,r.dot);effect("bleed",chest(m),"#ff5952",12);
      }
    }
    // Stable order even if a follow-up enqueues its own next strike.
    if(events.length){
      const due=events.filter(e=>e.at<=w.time+1e-8);
      if(due.length){events=events.filter(e=>e.at>w.time+1e-8);for(const e of due)e.fn()}
    }
    if(fx.length)fx=fx.filter(f=>w.time-f.start<f.life);
    buffs();
  }
  function hud(){
    if(remote)return remote.data.hud;
    if(!sync()||!playerAlive())return null;
    const count=(label,max,value=s.stacks,text)=>({label,max,value,text:text??(value+"/"+max)});
    const remaining=(label,k,max)=>count(label,max,left(k),left(k).toFixed(1)+"s");
    const recharge=(label,k,max)=>count(label,max,max-wait(k),wait(k)?Math.ceil(wait(k))+"s":"就緒");
    const toggle=(label,on)=>count(label,1,on?1:0,on?"就緒":"待機");
    const protection=()=>count("護盾",Math.max(1,Math.round(hp()*(key==="healer_a"?(lv>=10?.15:.10):.30))),Math.floor(s.shield));
    switch(key){
      case "swordsman_a":return s.riposte?toggle("反擊",true):active("fortify")?remaining("盾擊減傷","fortify",2):active("block")?remaining("盾勢","block",3):toggle("反擊",false);
      case "swordsman_b":return count("劍氣",5);
      case "warrior_a":return count("流血",5,Math.max(0,...Array.from(marks.values(),r=>r.bleed||0)));
      case "warrior_b":return active("undying")?remaining("不屈","undying",4):wait("deathWill")?recharge("不屈","deathWill",45):count("狂怒",36,Math.floor((1-percent())*10+1e-8)*4,Math.floor((1-percent())*10+1e-8)*4+"%");
      case "dwarf_warrior_a":return s.shield>=1?protection():active("wall")?remaining("鐵壁","wall",5):s.bash?toggle("暈擊",true):lv>=20?recharge("堡壘","fortress",60):toggle("穩固",true);
      case "dwarf_warrior_b":return count("震盪",4);
      case "rogue_a":return active("ambush")?remaining("伏擊","ambush",2):lv>=20?recharge("追擊","follow",3):toggle("繞背",w.mobs.some(m=>live(m)&&distance(m,actor())<54&&(actor().x-m.x)*m.dir<0));
      case "rogue_b":return lv>=20?count("反擊",3):active("counter")?remaining("反擊加速","counter",3):toggle("反手",true);
      case "tactician_a":return active("command")?remaining("號令","command",5):count("士氣",5);
      case "tactician_b":return active("weakness")&&live(s.mark)?remaining("弱點","weakness",6):count("洞察",3);
      case "mage_a":return count("超載",30,s.stacks*10+s.mana,s.stacks+"/3");
      case "mage_b":return count("冰霜",4,Math.max(0,...Array.from(marks.values(),r=>r.ice||0)));
      case "healer_a":return s.shield<1&&wait("emergency")?recharge("急救","emergency",30):protection();
      case "healer_b":return count("聖印",5);
      case "barrier_mage_a":return active("wardFor")?remaining("守護區","wardFor",11):toggle("守護區",false);
      case "barrier_mage_b":return count("術式",3,s.sigils.length);
      case "archer_a":return lv>=20?count("精準",4):lv>=10?count("專注",1,cap(s.still||0,1),s.still>=1?"就緒":"瞄準"):toggle("遠射",true);
      case "archer_b":return count("疾風",5);
      case "bard_a":return count("樂章",5,s.stacks,active("music")?s.stacks+"/5 · "+Math.floor(w.time-s.songStart)+"s":"0/5");
      case "bard_b":return count("音符",5,Math.max(0,...Array.from(marks.values(),r=>r.notes||0)));
      case "gambler_a":return lv>=15?count("連勝",3,s.stacks,s.face?s.face+"點 · "+s.stacks+"/3":"擲骰"):count("手氣",6,s.face);
      case "gambler_b":return s.saved?count("保留",6,s.saved):lv>=20?count("定骰",6,s.rolls%6):count("幸運",2);
    }
    return null;
  }
  function snapshot(){
    if(!sync()&&fx.length===0&&!s.guard&&!s.power&&!s.haste)return null;
    const list=[];
    for(const [m,r] of marks){
      const weak=s.mark===m&&active("weakness");
      if(!live(m)||!(r.ice||r.notes||r.bleed||weak))continue;
      list.push({serial:m.serial,ice:r.ice,notes:r.notes,bleed:r.bleed,weak});
    }
    return {hud:hud(),aura:aura(),speed:speed(),steady:steady(),shield:s.shield,ward:active("wardFor")?s.ward:null,
      sigils:s.sigils,decoy:active("shadowFor")?s.shadow:null,marks:list,
      fx:fx.map(f=>({...f,age:w.time-f.start}))};
  }
  function receive(data){remote=data?{data,at:w.time}:null}
  // The same vector vocabulary is used for predicted and confirmed impacts.
  // All glyphs are anchored in world space. No effects touch the HUD canvas.
  function draw(){
    if(!client)return;
    const data=remote?.data||snapshot(),calm=reducedFlash.matches;
    const t=calm?0:w.time;
    function stroke(points,color,width=1){
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
      for(const [x,y] of points)ctx.lineTo(x,y);
      ctx.stroke();
    }
    function ring(radius,color,width=1,n=24,turn=0,ry=radius){
      const path=[];
      for(let i=0;i<=n;i++){
        const angle=turn+i*Math.PI*2/n;path.push([Math.cos(angle)*radius,Math.sin(angle)*ry]);
      }
      stroke(path,color,width);
    }
    function shine(x,y,size,color="#fff9da"){
      ctx.fillStyle=color;
      ctx.fillRect(x-1,y-size,2,size*2);ctx.fillRect(x-size*.75,y-1,size*1.5,2);
      ctx.fillStyle="#fff";ctx.fillRect(x-.5,y-.5,1,1);
    }
    function rune(g,r,color,ward=false){
      ctx.save();ctx.translate(Math.round(g.x-cam),g.y-1);
      ctx.scale(1,.29);
      ctx.globalAlpha=.21;ctx.fillStyle=color;
      ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=.92;
      ring(r,color,3,32);ring(r*.8,"#fff7b7",1.5,6,t*.5);ring(r*.65,color,2,3,-t*.5);
      if(ward){
        ctx.scale(1,1/.29);
        const grad=ctx.createLinearGradient(0,-68,0,0);
        grad.addColorStop(0,"#56e5ff00");grad.addColorStop(1,"#56e5ffb0");
        ctx.globalAlpha=.36;ctx.fillStyle=grad;ctx.fillRect(-r,-68,r*2,68);
        ctx.globalAlpha=.86;
        for(const dir of [-1,1]){
          const x=r*dir;
          stroke([[x,-2],[x,-34],[x-dir*7,-43]],color,1.5);
          shine(x,-33+Math.cos(4*t)*2,4);
        }
      }
      ctx.restore();
    }
    for(const peer of w.team())if(peer.talent.path==="barrier_mage_a"&&peer.talent.wardTTL>0)
      rune({x:peer.talent.wardX,y:peer.talent.wardY},stronghold,"#7cdeff",true);
    if(!data)return;
    if(data.ward)rune(data.ward,stronghold,"#83ecff",true);
    for(const g of data.sigils||[])rune(g,45,"#e197ff");
    if(data.shield>=1){
      ctx.save();ctx.translate(actor().x-cam,actor().y-17);
      ctx.globalAlpha=.7+.15*Math.sin(5*t);
      ring(22,"#8bfffa",1.25,8,Math.PI/8,25);
      ring(23,"#fffdd3",.7,8,Math.PI/8,26);
      shine(16,-18,3);ctx.restore();
    }
    if(data.decoy){
      ctx.save();ctx.translate(data.decoy.x-cam,data.decoy.y);
      ctx.globalAlpha=.58;
      ctx.scale(data.decoy.dir||1,1);
      ctx.filter="brightness(.8) hue-rotate(55deg) saturate(1.4)";
      drawHeldSprite(sheetName("dagger"),4,true);
      ctx.filter="none";ctx.globalAlpha=.95;
      ring(13,"#c591ff",1.2,18,0,3);
      for(let j=0;j<5;j++)shine(Math.sin(t*4+j*5)*12,-(t*16+j*7)%42,1.6,"#c6abf7");
      ctx.restore();
    }
    for(const r of data.marks||[]){
      const m=w.mobs.find(v=>v.serial===r.serial);
      if(!live(m))continue;
      ctx.save();ctx.translate(Math.round(m.x-cam),m.y-m.h-13);
      if(r.weak){
        ctx.translate(0,m.h*.5+13);
        ring(8,"#ffc869",1.5,4,t);
        for(let j=0;j<4;j++){ctx.rotate(Math.PI*.5);stroke([[0,-5],[0,-11]],"#ffed9a",1.2)}
      }else{
        const n=r.bleed||r.ice||r.notes;
        const fill=r.bleed?"#ff7872":r.ice?"#8efcff":"#ffaaff";
        for(let i=0;i<n;i++){
          const x=(i-(n-1)/2)*5;
          ctx.fillStyle="#2e183d";ctx.fillRect(x-2,-2,4,5);
          ctx.fillStyle=fill;ctx.fillRect(x-1,-1,2,3);
          if(r.notes)stroke([[x+1,1],[x+1,-4],[x+3,-3]],fill);
        }
      }
      ctx.restore();
    }
    if(calm)return;
    for(const f of data.fx||[]){
      const u=(f.age+(remote?w.time-remote.at:0))/f.life;
      if(!(u>=0&&u<1))continue;
      const v=1-(1-u)**3,r=f.radius,color=f.color;
      ctx.save();
      ctx.translate(Math.round(f.x-cam),Math.round(f.y));
      ctx.globalAlpha=1-u*u;ctx.lineJoin="round";ctx.lineCap="round";
      if(f.kind==="wave"||f.kind==="arrow"){
        ctx.scale(f.dir,1);ctx.translate(u*r,0);
        if(f.kind==="arrow"){
          stroke([[-35,0],[0,0],[-6,-4],[0,0],[-6,4]],color,3);
          stroke([[-24,0],[0,0]],"#fff",1.2);
        }else{
          for(let j=0;j<3;j++){
            ctx.translate(-4,0);
            stroke([[-11,-26],[-2,-16],[2,0],[-2,16],[-11,26]],j===1?"#fff":color,4-j);
          }
        }
        shine(2,0,5);
      }else if(f.kind==="quake"){
        for(const dir of [1,-1]){
          ctx.save();ctx.scale(dir,1);ctx.translate(v*r,0);
          stroke([[0,0],[-8,-9],[-16,0],[-22,-25],[-26,-3],[-36,0]],color,4);
          stroke([[-5,-2],[-19,-2],[-22,-18]],"#fff8c2",2);ctx.restore();
        }
      }else if(f.kind==="slash"){
        ctx.rotate(u*1.1-1.3);
        for(const side of [-1,1]){
          ctx.scale(1,side);stroke([[-v*r,-r*.31],[0,-3],[r*v,r*.35]],color,3);
        }
        shine(0,0,6);
      }else if(f.kind==="jackpot"){
        for(let j=-2;j<=2;j++){
          ctx.save();ctx.translate(j*r*.39,-(1-u)*78-Math.abs(j)*2);
          ctx.rotate(u*4+j);
          ctx.fillStyle="#936320";ctx.fillRect(-7,-7,14,14);
          ctx.fillStyle="#fdda66";ctx.fillRect(-6,-6,12,12);
          ctx.fillStyle="#fff";ctx.fillRect(-5,-6,9,1);
          ctx.fillStyle="#873625";
          for(const x of [-3,2])for(const y of [-4,-1,2])ctx.fillRect(x,y,2,2);
          ctx.restore();
        }
      }else{
        const rings=f.kind==="sigil"||f.kind==="focus";
        const n=f.kind==="ice"?6:rings?4:20;
        if(f.kind!=="bleed")ring(r*v,color,Math.max(1,4-4*u),n,u*1.2);
        if(rings)ring(r*v*.80,"#fffed9",1.5,n,-u*2);
        for(let j=0;j<8;j++){
          const angle=j*Math.PI*.25+u*.27;
          const x=Math.cos(angle)*v*r*.8,y=Math.sin(angle)*v*r*.8;
          if(f.kind==="heal"||f.kind==="guard")shine(x,y-18*u,4,color);
          else if(f.kind==="notes"){
            stroke([[x,y],[x,y-7],[x+3,y-4]],color,1.5);
            ctx.fillStyle="#fff2fc";ctx.fillRect(x-3,y-1,4,3);
          }else stroke([[x*.65,y*.65],[x,y]],j%2?color:"#fff8db",2-u);
        }
      }
      ctx.restore();
    }
  }
  return {hit,cast,defend,absorb,steady,healed,spendMp,shift,roll,speed,ignore,stats:applyStats,
    decoy,slow,intercept,aura,tick,reset,hud,snapshot,receive,draw};
};
if(typeof document!=="undefined"&&typeof window!=="undefined")globalThis.talentCombat=globalThis.createTalentCombat();
