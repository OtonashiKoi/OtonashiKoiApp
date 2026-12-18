// Horizontal adventure kits. Only catalog.items is needed to build the shared
// field's allowlist. Imported skills on other badges retain their own rules.
const jobActionPlans = {};
const jobActionsByKey = new Map();
{
  const branch = (name, description, apply) => ({name, description, apply});
  const distance = name => branch(name,"位移距離 +8", (sk,n) => {
    sk.move.distance += Math.sign(sk.move.distance)*8*n;
  });
  const quick = (name,seconds=.5) => ({
    ...branch(name,"冷卻 −"+seconds+" 秒",(sk,n) => { sk.cooldownTurns -= seconds*n; }),
    seconds
  });
  // A discount can stand alone or accompany the existing talent. Keep its
  // side and parent stable so invested points survive this balance change.
  const thrift = talent => ({...(typeof talent==="string"?{name:talent}:talent),saveMp:1});
  const heavy = (name,amount=18) => branch(name,"追加 "+amount+"% 攻擊力",(sk,n) => sk.power += amount*n);
  const extend = (name,key,label,amount=1) => branch(name,label+"延長 "+amount+" 秒",(sk,n) => {
    const p = sk.procEffects.find(e=>e.key===key).params;
    p.duration.value = +(p.duration.value+amount*n).toFixed(2);
  });
  const amplify = (name,key,label,amount,unit="%") => branch(name,label+" +"+amount+unit,(sk,n) => {
    sk.procEffects.find(e=>e.key===key).params.value += amount*n;
  });
  // Raw effects use the same duration convention as activeAtRank. New secondary
  // effects are attached after scaling, in game seconds.
  const timed = (target,key,value,seconds) => ({target,key,params:{value,duration:{value:seconds}}});
  const self = (key,value,seconds) => timed("self",key,value,seconds/2);
  const enemy = (key,value,seconds) => timed("enemy",key,value,seconds/2);
  const add = (name,target,key,label,amount,seconds,unit="%") =>
    branch(name,label+" +"+amount+unit+(seconds?"，持續 "+seconds+" 秒":""),(sk,n)=>{
      sk.procEffects.push(timed(target,key,amount*n,seconds));
    });
  const healSelf = (name,amount=3) => add(name,"self","heal_over_time","回復最大 HP",amount,0);
  const guard = (name,seconds=3) => add(name,"self","damage_reduction","減傷",8,seconds);
  const expose = name => add(name,"enemy","damage_taken_up","敵人受到傷害",6,4);
  const stun = name => branch(name,"暈眩 +0.4 秒",(sk,n) => {
    sk.procEffects.push(timed("enemy","stun",100,.4*n));
  });
  const restore = (name,amount) => branch(name,"回復 +"+amount+" MP",(sk,n) => {
    sk.restoreMp = (sk.restoreMp||0) + amount*n;
  });
  // [MP, cooldown in seconds, power %, range]. Gross cost of one rotation:
  // 6–7 MP for melee, 8–9 MP for mixed/ranged, 11–12 MP for casters.
  // Focus works at zero MP. Spending on a discount never makes a spell free.
  const kit = (id,rows) => {
    const badge=catalog.items["job_"+id+"_v1"];
    const original = new Map(badge.jobSkills.map(s=>[s.key,s]));
    badge.jobSkills=rows.map(([suffix,name,plan,options,left,right],index)=>{
      const key=(id==="dwarf_warrior"?"dwarf":id)+"_"+suffix;
      const sk={key,name,description:"",role:["move","attack1","attack2","support"][index],
        procEffects:original.get(key)?.procEffects || [], ...options,branches:[left,right]};
      for (const option of sk.branches) {
        if(sk.role==="attack1" && option.seconds)
          option.description=(key==="bard_crescendo"?"詠唱後間隔":"主攻間隔")+" −"+(100*option.seconds/plan[1])+"%";
        if (option.saveMp) option.description=[name+"消耗 −"+option.saveMp+" MP",option.description].filter(Boolean).join(" · ");
      }
      jobActionPlans[key]=plan;
      jobActionsByKey.set(key,sk);
      return sk;
    });
  };
  // Travel is signed along the current facing. lift is initial upwards velocity
  // in world units/s. All landings use the normal platform and stair solver.
  const travel = (distance,seconds,lift=0,blink=false) => ({move:{distance,seconds,lift,blink}});
  const combo = (key,label,bonus) => ({bonusIf:key,bonusLabel:label,bonus});
  kit("swordsman",[
    ["dash","追風步",[1,4],travel(68,.19),distance("長驅"),guard("護刃")],
    ["armor_rend","碎甲斬",[1,5,212,65],{rankPower:19},amplify("破甲","def_down","降防",6,""),quick("連斬")],
    ["crescent","弦月斬",[2,7,160,80],combo("def_down","降防",45),heavy("滿月"),healSelf("月華")],
    ["shield_bash","舉步若堅",[2,8],{},amplify("盾勢","block_chance_up","格擋率",7),extend("磐石","def_up","防禦")],
  ]);
  kit("warrior",[
    ["charge","蠻牛衝鋒",[1,5],travel(82,.25,76),distance("奔襲"),add("戰吼","self","final_damage_up","最終傷害",7,3)],
    ["cleave","裂地斧",[2,4,183,72],{rankPower:18,procEffects:[enemy("damage_taken_up",10,4)]},
      amplify("裂傷","damage_taken_up","易傷",5),stun("震盪")],
    ["death_will","死亡意志",[3,12,185,78],{desperation:true},
      extend("絕境","invincible_short","無敵",.25),healSelf("浴血",4)],
    ["berserk","狂怒",[1,10],{},amplify("燃血","atk_up","攻擊",8),extend("怒火","atk_up","攻擊提升")],
  ]);
  kit("dwarf_warrior",[
    ["roll","鐵輪翻滾",[1,4],travel(56,.23,58),quick("軸承"),guard("鐵殼")],
    ["quake_strike","震地重擊",[2,8,197,65],{rankPower:20},extend("暈擊","stun","暈眩",.3),heavy("撼地")],
    ["anvil","破山槌",[2,5,160,74],combo("stun","暈眩",72),heavy("重鑄",22),expose("鑿痕")],
    ["iron_wall","鐵壁",[2,10],{},amplify("鋼壁","damage_reduction","減傷",6),extend("堡壘","def_up","防禦")],
  ]);
  kit("rogue",[
    ["shadow_step","影步",[1,3],travel(74,.14),distance("追影"),add("殘像","self","agi_up","敏捷",5,3,"")],
    ["backstab","背刺",[1,5,200,49],{...combo("hit_down","命中降低",65),rankPower:12},heavy("穿心",24),quick("連刺")],
    ["smoke_bomb","煙霧彈",[2,8,108,90],{procEffects:[enemy("hit_down",20,4)]},amplify("濃煙","hit_down","降低命中",8,""),expose("毒霧")],
    ["veil","夜幕",[2,9],{procEffects:[self("dodge_up",22,5),self("final_damage_up",12,5)]},
      extend("潛行","dodge_up","迴避"),amplify("伏擊","final_damage_up","最終傷害",6)],
  ]);
  kit("mage",[
    ["blink","星移",[3,5],travel(80,.1,0,true),distance("遠星"),thrift("微光")],
    ["mana_burst","魔力爆炎",[3,6,200,150],{rankPower:7},heavy("焚天",22),thrift("餘燼")],
    ["mana_drain","魔力衰減",[4,8,135,140],{restoreMp:5},restore("虹吸",2),amplify("蝕魔","final_damage_down","削弱傷害",6)],
    ["focus","冥想",[0,14],{restoreMp:15,procEffects:[self("final_damage_up",15,6)]},
      restore("泉湧",5),extend("凝神","final_damage_up","增傷")],
  ]);
  kit("healer",[
    ["wing","光翼",[2,6],travel(60,.27,194),distance("展翼"),healSelf("羽落")],
    ["holy_light","聖光術",[3,5,50,145],{...combo("atk_down","攻擊降低",20),rankPower:5},thrift(amplify("回春","heal_over_time","回復最大 HP",3)),heavy("灼光",10)],
    ["judgment","審判之矛",[3,7,60,150],{rankPower:4,procEffects:[enemy("atk_down",15,4)]},stun("裁決"),expose("宣判")],
    ["divine_shield","神聖護盾",[3,10],{procEffects:[self("damage_reduction",30,4),self("heal_over_time",18,0)]},
      extend("聖佑","damage_reduction","減傷"),amplify("治癒","heal_over_time","回復最大 HP",4)],
  ]);
  kit("archer",[
    ["retreat","翻身後撤",[1,4],travel(-68,.22,98),distance("遠離"),quick("輕身")],
    // Keep the room's existing action IDs. Paid SP (including paths) stays
    // with the hotbar slot so the free starter and refund rules don't change.
    ["blast_arrow","射箭",[0,5,0,300],{normalBow:true,arrow:true,saveAs:"archer_pierce_arrow",procEffects:[]},
      branch("連珠","雙發機率 +3 個百分點",(sk,n)=>{sk.doubleChance+=3*n}),quick("快弦",.15)],
    ["pierce_arrow","穿刺箭",[2,5,145,155],{arrow:true,saveAs:"archer_blast_arrow",procEffects:[self("atk_up",20,4),enemy("def_down",15,4)]},heavy("貫心"),amplify("穿甲","def_down","降防",6,"")],
    ["aim","瞄準",[2,8],{},amplify("鷹眼","crit_rate_up","爆擊率",6),extend("定神","crit_rate_up","爆擊率提升")],
  ]);
  kit("tactician",[
    ["feint","佯退",[1,5],travel(-64,.2),quick("假動作"),add("誘敵","self","dodge_up","迴避",8,3,"")],
    ["formation_break","兵法破陣",[3,6,90,80],{...combo("def_down","降防",45),rankPower:6,tempo:{fixed:.74,weapon:.60}},heavy("強攻"),extend("滲透","def_ignore","無視防禦")],
    ["analysis","戰術分析",[2,7,102,130],{},amplify("洞察","def_down","降防",6,""),amplify("干擾","atk_down","削弱攻擊",5)],
    ["command","號令",[2,10],{procEffects:[self("final_damage_up",16,5),self("def_up",12,5)]},
      amplify("進軍","final_damage_up","最終傷害",6),guard("固守",5)],
  ]);
  kit("bard",[
    ["waltz","圓舞步",[1,4],travel(66,.27,130),distance("滑步"),add("快板","self","agi_up","敏捷",4,3,"")],
    ["crescendo","漸強曲",[3,4,105,148],{...combo("atk_down","攻擊降低",40),rankPower:7},quick("反覆"),restore("迴音",2)],
    ["silence_song","沉靜之歌",[2,7,105,130],{},amplify("低鳴","atk_down","削弱攻擊",6),expose("破音")],
    ["battle_anthem","激昂旋律",[3,9],{restoreMp:4},extend("長音","atk_up","攻擊提升"),amplify("急奏","agi_up","敏捷",4,"")],
  ]);
  kit("barrier_mage",[
    ["gate","鏡門",[2,5],travel(72,.12,0,true),quick("折躍"),guard("鏡盾")],
    ["barrier","八門盾甲",[3,7,102,120],{rankPower:5},amplify("開門","damage_taken_up","易傷",5),thrift(extend("鎖門","damage_taken_up","易傷"))],
    ["reflect","束縛之陣",[3,8,146,125],combo("damage_taken_up","易傷",52),stun("禁錮"),heavy("崩陣")],
    ["ward","護身結界",[3,11],{procEffects:[self("damage_reduction",25,6),self("block_chance_up",12,6)]},
      extend("續界","damage_reduction","減傷"),healSelf("生門",5)],
  ]);
  kit("gambler",[
    ["shuffle","洗牌",[1,4],travel(62,.19,80),distance("換位"),add("吉兆","self","luk_up","幸運",6,4,"")],
    ["ricochet","飛骰",[2,4,100,110],{roll:true,tempo:{fixed:.70,weapon:.65}},heavy("重骰"),quick("快手",.25)],
    ["loaded_dice","千術",[3,9,138,110],{},extend("出千","force_crit_fail","攻擊失敗狀態",.5),expose("加注")],
    ["turn_the_table","將大局逆轉吧",[2,6],{trigger:"on_dice_one",condition:{weaponType:"dice"}},
      amplify("順風","luk_up","幸運",8,""),healSelf("翻盤",6)],
  ]);
}
// Party pulses use the same skill cue as the caster's animation. Only the
// remote portion is defined here. The caster retains the trained self effects.
const partyPulses={
  healer_divine_shield:{badge:"job_healer_v1",effect:"damage_reduction",value:15,seconds:4,hpPct:20,label:"回復 20% 最大 HP、減傷 15%"},
  tactician_command:{badge:"job_tactician_v1",effect:"final_damage_up",value:10,seconds:5,label:"最終傷害 +10%"},
  bard_battle_anthem:{badge:"job_bard_v1",effect:"agi_up",value:6,seconds:4,mp:4,label:"回復 4 MP、敏捷 +6"},
  barrier_mage_ward:{badge:"job_barrier_mage_v1",effect:"damage_reduction",value:18,seconds:6,label:"減傷 18%"},
};
const partyPulseRadius=180;
const partyEffectKeys={};
for(const [key,pulse] of Object.entries(partyPulses))
  (partyEffectKeys[pulse.effect]??=[]).push("team:"+key);
const jobCombatNotes={
  swordsman_armor_rend:"格擋後，近戰傷害 +20% 持續 3 秒",
  warrior_berserk:"狂怒期間 HP 低於 40% 時額外減傷 20%",
  dwarf_quake_strike:"近戰追擊已暈眩的目標時傷害 +15%",
  mage_mana_drain:"次要目標承受 35% 傷害",
  bard_crescendo:"沿途每穿過一隻敵人增傷 6%，最多 24%",
  mage_mana_burst:"次要目標承受基礎傷害的 25%，命中後 3 秒內，下一次魔力衰減命中額外回復 3 MP",
  rogue_shadow_step:"2 秒內下一次背刺命中可直接觸發追加傷害",
  archer_pierce_arrow:"箭飛行滿 160 單位，追加 30% 攻擊力",
  gambler_ricochet:"最終 1、2 點命中時回復 2 MP，冷卻縮短 0.1 秒",
  barrier_mage_reflect:"命中易傷目標時回復 2 MP，每次施放限一次",
};
function enhanceJobAction(sk,rank,leftRank=0,rightRank=0) {
  if (!sk.branches) return sk;
  // activeAtRank has cloned the effects. Movement records also need a fresh
  // copy so hovering a rank preview cannot change a later cast.
  if (sk.move) sk.move={...sk.move,distance:sk.move.distance+Math.sign(sk.move.distance)*2*(rank-1)};
  if(sk.normalBow){
    sk.doubleChance=15+rank-1;
    sk.arrowBonus=sk.firstPrimary ? 5*(rank-1) : 0;
  }
  for (const [side,option] of sk.branches.entries()) {
    const n=side===0?leftRank:rightRank;
    if (n<=0) continue;
    if (option.saveMp) sk.mpCost-=option.saveMp*n;
    option.apply?.(sk,n);
  }
  const text=[];
  if(sk.firstPrimary && sk.key==="mage_mana_burst"){
    sk.firstTargetPct=115;
    text.push("首個目標承受基礎傷害的 "+sk.firstTargetPct+"%");
  }
  if(sk.firstPrimary && !sk.normalBow)text.push("套用裝備增傷與爆擊");
  if(sk.arrowBonus)text.push("每箭傷害 +"+sk.arrowBonus+"%");
  if(sk.normalBow)text.push("普通射箭 · "+sk.doubleChance+"% 機率快速再射一箭，每箭獨立判定");
  if (sk.move) text.push("位移時無敵");
  if (sk.bonusIf) text.push("對"+sk.bonusLabel+"中的敵人追加 "+sk.bonus+"% 攻擊力");
  if (sk.desperation) text.push("每損失 1% HP 追加 1% 攻擊力");
  if (sk.roll) text.push("1～6 點依序造成 "+diceFacePct.map(p=>sk.power*p/100).join("／")+"% 攻擊傷害");
  if (sk.restoreMp) text.push((sk.power?"命中時":"")+"回復 "+sk.restoreMp+" MP");
  if(sk.role==="attack1" && sk.procEffects?.some(e=>e.key==="stun" || e.key==="freeze"))
    text.push("主攻控場對同一目標每 5 秒一次");
  if(jobCombatNotes[sk.key])text.push(jobCombatNotes[sk.key]);
  const pulse=partyPulses[sk.key];
  if(pulse)text.push("隊友"+pulse.label+" "+pulse.seconds+" 秒");
  sk.special=text.join(" · ");
  return sk;
}
