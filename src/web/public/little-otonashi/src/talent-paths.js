// Shared route registry. The order of the tiers is also the prerequisite chain.
globalThis.StoryTalentPaths=(()=>{
  const paths=new Map();
  function route(job,side,name,passive,weapon,icons,...tiers){
    const id="job_"+job+"_v1";
    const art=icons.split(" ").map(k=>"assets/skill-icons/"+(k.startsWith("#")?id+"-training_"+k.slice(1):k)+".webp");
    const steps=tiers.map((tier,i)=>{
      const [name,text]=tier.split("|");return {level:(i+1)*5,name,text,icon:art[i]};
    });
    if(!paths.has(id))paths.set(id,[]);
    paths.get(id).push({key:job+"_"+side,name,passive,weapon,shield:weapon.endsWith("_1h")||weapon==="dagger",icon:art[0],steps});
  }
  route("swordsman","a","守護騎士","不破之盾","sword_1h","#0 swordsman_armor_rend swordsman_shield_bash holyblade_bulwark",
    "格擋反擊|格擋後，下一擊傷害提高 50%。","盾牌精通|碎甲斬命中後格擋率提高 12%，持續 3 秒。",
    "生命防禦|格擋回復 3% 最大 HP，冷卻 3 秒。","守護之心|反擊時追加 75% 攻擊力的範圍盾擊，減傷 20% 持續 2 秒。");
  route("swordsman","b","大劍劍豪","劍氣解放","sword_2h","#2 swordsman_dash swordsman_crescent holyblade_pierce",
    "劍氣累積|每次出招命中累積 1 層劍氣，最多 5 層。","劍氣強化|每層劍氣提高 3% 傷害。",
    "弦月劍波|滿層弦月斬消耗劍氣，發射 80% 攻擊力的貫穿劍波。","劍氣縱橫|劍波提升至 150% 攻擊力，距離增加 80%。");
  route("warrior","a","征服者","戰場掠奪","axe_1h","#0 warrior_charge warrior_death_will warrior_cleave",
    "割裂|命中有 25% 機率造成流血，每秒 20% 攻擊力，持續 5 秒。","荊棘盾緣|格擋時使周圍敵人流血。",
    "汲血|攻擊流血目標回復 1% 最大 HP，冷卻 1 秒。","血潮|裂地斧引爆剩餘流血傷害並擴散。");
  route("warrior","b","狂戰士","嗜血狂怒","axe_2h","#2 warrior_berserk warrior_cleave warrior_death_will",
    "背水|每損失 10% HP，傷害提高 4%。","狂亂|HP 低於 50% 時攻速提高 15%。",
    "血性|HP 低於 30% 時爆擊率提高 15%。","不屈|死亡意志發動後 4 秒內至少保留 1 HP，冷卻 45 秒。");
  route("dwarf_warrior","a","鋼鐵堡壘","鋼鐵意志","mace_1h","#0 dwarf_quake_strike dwarf_iron_wall holyblade_bulwark",
    "鋼甲|獲得相當於防禦力 25% 的額外攻擊力。","盾震|格擋後下一次震地重擊必定暈眩一般怪物。",
    "扎根|鐵壁期間免疫擊退。","最後防線|受到致命傷害時獲得最大 HP 30% 的護盾，冷卻 60 秒。");
  route("dwarf_warrior","b","地震破壞","大地共鳴","mace_2h","#2 dwarf_roll dwarf_anvil dwarf_quake_strike",
    "震盪|重擊命中累積震盪，最多 4 層。","厚積|每層震盪提高 5% 技能傷害。",
    "裂地|滿層破山槌向左右發出 100% 攻擊力地震波。","餘震|地震波 0.5 秒後再次爆發，造成原傷害的 60%。");
  route("rogue","a","暗殺者","致命死角","dagger","rogue_backstab rogue_shadow_step rogue_veil #1",
    "襲背|從背後攻擊提高 25% 傷害。","殺機|影步或瞬影穿刺後爆擊率提高 20%，持續 2 秒。",
    "追影|背刺爆擊時影步冷卻減少 1 秒，每秒最多一次。","追命|背刺命中背面時追加 60% 追擊，冷卻 3 秒。");
  route("rogue","b","閃避反擊","殘影步法","dagger","#2 #0 rogue_smoke_bomb rogue_shadow_step",
    "反手|迴避或格擋成功後以 65% 攻擊力反擊。","疾刃|反擊命中後攻速提高 15%，持續 3 秒。",
    "分身|迴避後留下 2 秒殘影，引開一般怪物。","亂舞|成功迴避或格擋共 3 次，對周圍發動三次 50% 攻擊力的亂舞。");
  route("tactician","a","戰場指揮","全軍號令","sword_1h","#0 tactician_feint tactician_command holyblade_bulwark",
    "士氣|命中或格擋累積士氣，最多 5 層。","鼓舞|每層提高自己與附近隊友 2% 傷害。",
    "進軍|滿士氣施放號令，隊伍攻速提高 10%，持續 5 秒。","堅守|號令期間自己與附近隊友減傷 12%。");
  route("tactician","b","破陣策士","洞悉弱點","sword_1h","#1 tactician_analysis tactician_formation_break tactician_command",
    "觀察|連續命中同一目標 3 次，標記弱點 6 秒。","看破|對標記目標額外無視 15% 防禦。",
    "破陣|兵法破陣消耗標記，追加 100% 攻擊力傷害。","集火|標記目標受到全隊的傷害提高 8%。");
  route("mage","a","爆炎法師","魔力超載","staff_2h","mage_mana_burst #1 mage_focus mage_mana_drain",
    "超載|每消耗 10 MP 累積 1 層超載，最多 3 層。","增幅|每層超載提高 6% 魔法傷害。",
    "復燃|滿層魔力爆炎消耗超載，觸發 60% 傷害的二次爆炸。","焚天|二次爆炸範圍增加 50%，造成原傷害的 80%。");
  route("mage","b","冰霜法師","極寒領域","staff_2h","mage_mana_drain mage_blink #0 mage_mana_burst",
    "凝霜|法術命中附加冰霜，持續 5 秒。","寒意|每層冰霜降低 10% 移速。",
    "冰封|累積 4 層冰霜使一般怪物冰凍 1.5 秒。","碎冰|攻擊冰凍目標引發 100% 攻擊力的碎冰爆炸。");
  route("healer","a","神聖祭司","生命共鳴","staff_1h","#0 healer_holy_light healer_divine_shield healer_wing",
    "餘光|有效治療量的 20% 轉為護盾，上限為最大 HP 的 10%。","聖佑|護盾上限提升至受益者最大 HP 的 15%。",
    "淨化|神聖護盾額外解除一個負面狀態。","緊急治療|自己或附近隊友 HP 低於 30% 時自動回復 20% 最大 HP，冷卻 30 秒。");
  route("healer","b","聖盾審判","神聖裁決","staff_1h","#2 healer_holy_light healer_judgment #1",
    "聖印|施放治療技能或格擋成功累積聖印，最多 5 層。","灼光|每層聖印提高 5% 聖光術傷害。",
    "審判|審判之矛消耗聖印，每層追加 25% 攻擊力傷害。","聖裁|滿層審判之矛召喚 100% 攻擊力聖光，附近隊友回復 10% 最大 HP。");
  route("barrier_mage","a","守護結界","不動要塞","staff_1h","#1 barrier_mage_ward #0 #2",
    "守護區|護身結界在腳下生成持續 8 秒的守護區。","庇護|守護區內自己與隊友減傷 10%。",
    "固守|區內格擋延長守護區 1 秒，最多延長 3 秒。","折射|每 3 秒抵擋一枚敵方普通飛彈。");
  route("barrier_mage","b","爆破結界","連鎖術式","staff_2h","barrier_mage_barrier #0 barrier_mage_reflect barrier_mage_gate",
    "布陣|攻擊技能在命中位置留下術式，最多 3 個，持續 12 秒。","滯足|術式內敵人移速降低 25%。",
    "解印|束縛之陣引爆已布置的術式，每個造成 80% 攻擊力傷害。","連鎖爆破|同時引爆 3 個術式，追加 180% 攻擊力範圍傷害。");
  route("archer","a","神射手","鷹眼專注","bow","archer_aim #1 archer_pierce_arrow archer_blast_arrow",
    "遠射|距離越遠，傷害越高，最高提高 25%。","凝神|靜止 1 秒後爆擊率提高 15%。",
    "穿心|穿刺箭在距離 160 以上命中時追加 30% 傷害。","狙擊|每第 4 次精準命中追加 180% 攻擊力狙擊箭。");
  route("archer","b","游擊射手","疾風連射","bow","archer_retreat #0 archer_aim archer_pierce_arrow",
    "追風|每移動 60 單位累積 1 層疾風，最多 5 層。","快弦|每層疾風提高 4% 攻速。",
    "輕身|翻身後撤補充 3 層疾風。","連射|滿層射箭消耗疾風，追加兩支各 45% 傷害的箭。");
  route("bard","a","戰歌詩人","永不停歇的樂章","bow","#0 #1 bard_battle_anthem bard_crescendo",
    "節奏|交替施放不同主動技能累積音符，最多 5 層。","快板|每層提高自己與附近隊友 2% 攻速。",
    "激昂|滿層施放激昂旋律，隊伍傷害提高 10%，持續 5 秒。","長歌|維持樂章 15 秒後，每 3 秒回復附近隊友和自己 2% 最大 MP。");
  route("bard","b","魔音詩人","不協和音","bow","bard_silence_song bard_waltz bard_crescendo bard_battle_anthem",
    "附音|命中時為敵人附加音符，最多 5 層。","弱音|每層降低敵人 3% 攻擊力。",
    "破音|漸強曲引爆全部音符，每層造成 30% 攻擊力傷害。","回聲|滿層引爆向周圍傳播 2 層音符。");
  route("gambler","a","豪賭","孤注一擲","dice","gambler_ricochet #0 #1 gambler_turn_the_table",
    "梭哈|6 點傷害提高 50%，1 點傷害減半。","手氣|5、6 點使下一次爆擊率提高 20%。",
    "連莊|連續高點每次提高 10% 傷害，最多 3 層。","大獎|連續兩次擲出 6 點，觸發三波 100% 攻擊力金色骰雨。");
  route("gambler","b","千術","命運操盤","dice","gambler_loaded_dice #3 gambler_shuffle #2",
    "轉運|每次擲出 1、2 點累積 1 層幸運。","保底|累積 2 層後，下次骰子至少為 4 點。",
    "藏骰|使用千術後，下次可再使用上一次的高點數。","定局|每第 6 次有效擲骰固定為 6 點。");
  const list=id=>paths.get(id)||[];
  const get=(id,key)=>list(id).find(p=>p.key===key)||null;
  const matches=(path,weapon,shield)=>!!path && path.weapon===weapon && (!path.shield||!!shield);
  function migrate(h){
    if(!h||h.talentTreeVersion>=1)return h;
    const ranks={...h.skillTraining};
    for(const [id,old] of Object.entries(ranks)){
      if(!old||!/^job_[a-z_0-9]+_v1$/.test(id))continue;
      const invested=Object.values(old).some(n=>Number.isInteger(n)&&n>0);
      if(invested)h.talentRefundNotice=true;
      ranks[id]={legacyBase:[],...((old.legacySP||(!old.legacyBase&&invested))?{legacySP:1}:{})};
    }
    h.skillTraining=ranks;h.talentPaths={};h.talentTreeVersion=1;
    return h;
  }
  return {list,get,matches,migrate};
})();
function talentPathsFor(id){return StoryTalentPaths.list(baseBadgeId(id));}
function selectedTalentPath(id){
  const base=baseBadgeId(id);
  return StoryTalentPaths.get(base,hero.talentPaths?.[base]);
}
function talentGearReady(path){
  const shield=hero.gear.shield;
  return StoryTalentPaths.matches(path,equippedFamily(),shield && FieldLoot.isShield(hero.variants?.[shield]?.baseId||shield));
}
function talentLevel(id){return Math.min(20,professionProgress(id).level+(hero.jobCarry?.[id]||0));}
function activeTalentPath(){
  const id=hero.gear.job_eq;
  if(!id||hero.downed)return null;
  const path=selectedTalentPath(id);
  if(!path||!talentGearReady(path))return null;
  const level=talentLevel(id);
  return level>=5?{key:path.key,level}:null;
}
function talentPathBlock(id,path){
  if(id!==hero.gear.job_eq||!talentPathsFor(id).includes(path))return "請先裝備此職業徽章";
  if(guildTrialActive())return "試用中無法切換流派";
  if(talentLevel(id)<5)return "職業 Lv.5 解鎖";
  if(cloudExpedition||hero.downed||room.tutorial||!(room.district||room.facility))return "回城後可免費切換";
  if(selectedTalentPath(id)===path)return "已選擇此流派";
  return "";
}
function chooseTalentPath(id,path){
  const block=talentPathBlock(id,path);
  if(block){notice(block);return false;}
  (hero.talentPaths??={})[baseBadgeId(id)]=path.key;
  if(typeof talentCombat!=="undefined")talentCombat.reset();
  save();syncHUD();
  notice(path.name+(talentGearReady(path)?" · 已啟用":" · 裝備"+passiveWeaponNames[path.weapon]+(path.shield?"與盾牌":"")+"後生效"));
  return true;
}
