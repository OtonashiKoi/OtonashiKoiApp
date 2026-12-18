// Resource readout above the action keys. No simulation or per-frame layout
// reads here: the combat clock decides when to call updateTalentMeter.
const updateTalentMeter=(()=>{
  let meter,icon,label,value,gauge,last="";
  function make(parent,tag,text=""){
    const el=document.createElement(tag);
    el.textContent=text;parent.append(el);
    return el;
  }
  function missing(path){
    const need=[];
    if(equippedFamily()!==path.weapon)need.push(passiveWeaponNames[path.weapon]);
    const off=hero.gear.shield;
    if(path.shield && !FieldLoot.isShield(hero.variants?.[off]?.baseId||off))need.push("盾牌");
    return need.join("＋");
  }
  function describe(box){
    const id=hero.gear.job_eq,path=selectedTalentPath(id);
    if(!path)return;
    const head=make(box,"div"),img=make(head,"img");
    img.src=path.icon;img.alt="";
    make(head,"strong",path.passive);
    make(head,"kbd",actionHint("skills"));
    const lack=missing(path);
    const info=make(box,"small",path.name+" · "+(lack?"未啟用，需裝備"+lack:label.textContent+" "+value.textContent));
    if(lack)info.className="missing-weapon";
    const level=talentLevel(id);
    for(const step of path.steps){
      if(step.level>level){
        make(box,"small","Lv."+step.level+" 解鎖 "+step.name);
        break;
      }
      make(box,"p",step.name+"　"+step.text);
    }
  }
  function init(){
    meter=make(document.querySelector(".combat-deck"),"button");
    meter.id="talent-meter";meter.type="button";
    icon=make(meter,"img");icon.alt="";icon.draggable=false;
    label=make(meter,"b");value=make(meter,"span");
    gauge=make(meter,"i");gauge.setAttribute("aria-hidden","true");
    meter.onclick=()=>{dismissHotbarTip();openPanel("skills")};
    attachTreeTip(meter,hotbarTip,describe,true);
  }
  return function updateTalentMeter(){
    const id=hero.gear.job_eq;
    const path=id && !hero.downed && !guildTrialActive() && selectedTalentPath(id);
    if(!path || talentLevel(id)<5){
      if(meter && !meter.hidden){
        if(hotbarTip.ownerNode===meter)dismissHotbarTip();
        meter.hidden=true;last="";
      }
      return;
    }
    const lack=missing(path);
    const data=!lack && talentCombat.hud();
    const title=lack?path.name:data?.label||path.passive;
    const text=lack?"需"+lack:data?.text??"待機";
    const max=data?.max||1,progress=Math.round(100*Math.min(1,Math.max(0,(data?.value||0)/max)));
    const signature=[path.key,title,text,progress,max,lack].join("/");
    if(last===signature)return;
    if(!meter)init();
    if(meter.dataset.path!==path.key){
      meter.dataset.path=path.key;icon.src=path.icon;
      if(hotbarTip.ownerNode===meter)dismissHotbarTip();
    }
    meter.hidden=false;last=signature;
    if(label.textContent!==title)label.textContent=title;
    if(value.textContent!==text)value.textContent=text;
    meter.classList.toggle("unavailable",!!lack);
    meter.classList.toggle("charged",progress===100);
    meter.setAttribute("aria-label",path.name+" · "+title+" "+text+" · 查看技能樹");
    gauge.style.setProperty("--amount",progress+"%");
    // Discrete charges get pips. Fractional timers and shields use a smooth bar.
    const parts=title==="超載"?3:/^\d+\/\d+/.test(text)&&max<=6?max:1;
    gauge.style.setProperty("--segment",100/parts+"%");
  };
})();
