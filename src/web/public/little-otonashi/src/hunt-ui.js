// The room owns the count, chest deadline, eligible choices and buff durations.
// Rendering a repeated state must not open a second chest or replay the warning.
const huntUI=(()=>{
  const stage=document.querySelector(".stage");
  const cards=[
    ["drop","幸運眷顧","掉寶率"],
    ["gold","黃金祝福","素材數量"],
    ["xp","智慧恩賜","經驗值"],
  ];
  const ranks=["普通","稀有","史詩","傳說"];
  const numbers=["Digit1","Digit2","Digit3"];
  const dom=(parent,tag,cls,txt)=>{
    const element=document.createElement(tag);
    element.className=cls;
    if(txt)element.textContent=txt;
    parent.append(element);
    return element;
  };
  const root=dom(stage,"section","hunt-wrap");
  root.hidden=true;
  const haze=dom(root,"div","hunt-haze");
  // Keep the vignette behind ALL overlays.
  stage.insertBefore(haze,document.getElementById("world").nextSibling);
  const meter=dom(root,"div","hunt-meter");
  meter.setAttribute("role","progressbar");
  meter.setAttribute("aria-label","地圖狩獵");
  meter.setAttribute("aria-valuemax","150");
  const crest=dom(meter,"div","hunt-crest");
  const face=dom(crest,"canvas","hunt-face");
  face.width=156;face.height=124;
  const label=dom(meter,"b","hunt-title");
  const total=dom(meter,"strong","hunt-total");
  const target=dom(meter,"span","hunt-target");
  const track=dom(meter,"div","hunt-track");
  const ghost=dom(track,"div","hunt-ghost");
  const fill=dom(track,"div","hunt-fill");
  const ticks=[30,50,75,100,125].map(n=>{
    const tick=dom(track,"span","hunt-tick");
    tick.style.left=n/1.5+"%";
    return [n,tick];
  });
  const peak=dom(meter,"div","hunt-peak");
  const msg=dom(root,"div","hunt-flash");
  msg.setAttribute("role","status");
  const alert=dom(root,"div","hunt-alert");
  alert.setAttribute("role","alert");
  const alertStrip=dom(alert,"div","hunt-stripe");
  dom(alertStrip,"b","", "強敵警告");
  const alertName=dom(alertStrip,"span","");
  const wait=dom(root,"output","hunt-wait");
  const boons=dom(stage,"aside","hunt-boons");
  boons.setAttribute("aria-label","狩獵祝福");
  const dialog=dom(stage,"dialog","hunt-reward");
  dialog.setAttribute("aria-labelledby","hunt-caption");
  dialog.oncancel=e=>e.preventDefault();
  const heading=dom(dialog,"h2","hunt-caption");
  heading.id="hunt-caption";
  const open=dom(dialog,"button","hunt-open");
  open.type="button";
  const chest=dom(open,"span","hunt-treasure");
  const sky=dom(chest,"span","hunt-sky");
  const lid=dom(chest,"canvas","hunt-lid");
  const chestBase=dom(chest,"canvas","hunt-base");
  dom(open,"b","","開啟寶箱");
  const row=dom(dialog,"div","hunt-row");
  const clock=dom(dialog,"p","hunt-clock");
  const timer=dom(clock,"time","");
  dom(clock,"small","","逾時自動選擇最高加成");

  // Pixel badges share palette and a 1px dark outline with the treasure chest.
  const color={o:"#261b2c",u:"#503044",r:"#af412d",b:"#79343a",g:"#d2803e",y:"#ffcd61",w:"#fff7be",s:"#ff7660",t:"#61ffdd",a:"#267ca2",h:"#f9fff6"};
  function stamp(parent,pattern,cls){
    const c=dom(parent,"canvas",cls);
    c.width=pattern[0].length;c.height=pattern.length;
    c.setAttribute("aria-hidden","true");
    const g=c.getContext("2d");
    pattern.forEach((line,y)=>Array.from(line).forEach((px,x)=>{
      if(color[px]){g.fillStyle=color[px];g.fillRect(x,y,1,1);}
    }));
    return c;
  }
  const crossed=stamp(crest,[
    "ooo.........ooo","ohwoo.....oowho","owtyo.....oytwo",".oytyo...oytyo.",".ooytyo.oytyoo.","...oytyoytyo...","....oytytyo....","...gooytyoog...","..owyoytyoywo..","...owyoooywo...","..oroyg.gyoro..",".ogro.o.o.orgo.","owgo.......ogwo","oyo.........oyo","oo...........oo"
  ],"hunt-cross");
  stamp(peak,[
    "......o......",".....owo.....","oo....y....oo","owo..oyo..owo",".yyooywyooyy.",".gyyyytyyyyg.",".gygytatygyg.",".ggyyyayyygg.",".ogggggggggo.",".owyyyyyyyyo.",".ooooooooooo."
  ],"hunt-crown");
  function drawChest(c,top){
    c.width=44;c.height=top?16:22;
    const ctx=c.getContext("2d");
    const box=(x,y,w,h,col)=>{ctx.fillStyle=color[col];ctx.fillRect(x,y,w,h);};
    const trim=(x,y,w,h)=>{
      box(x,y,w,h,"o");box(x+1,y+1,w-2,h-2,"g");
      box(x+1,y+1,w-2,h-4,"y");box(x+1,y+1,w-2,1,"w");
    };
    if(top){
      box(6,0,32,14,"o");box(3,2,38,12,"o");box(1,5,42,9,"o");
      box(4,3,36,10,"r");box(2,6,40,7,"r");box(7,1,30,3,"g");
      box(4,4,36,2,"s");box(3,9,38,1,"b");box(3,12,38,1,"u");
      for(const x of [4,33]){trim(x+1,1,6,14);trim(x,5,6,11);box(x+1,6,1,6,"w");box(x+2,9,2,2,"b");}
      trim(0,12,44,4);trim(16,7,12,9);trim(19,5,6,7);box(18,9,8,6,"g");
    }else{
      box(1,5,42,15,"o");box(2,6,40,13,"b");
      for(const y of [7,11,15]){box(2,y,40,3,"r");box(3,y+2,38,1,"b");}
      for(const x of [4,34]){trim(x,5,6,17);box(x+2,12,2,2,"b");}
      trim(0,5,44,4);trim(2,16,40,4);
      for (const x of [1,35]){trim(x,15,8,5);box(x+3,17,2,1,"b");}
      trim(16,2,12,13);trim(19,0,6,16);box(18,4,8,9,"o");
      box(19,4,6,8,"a");box(20,3,4,10,"a");box(19,5,5,4,"t");box(20,4,3,3,"w");
      box(21,6,2,2,"o");box(21,8,2,3,"u");
    }
  }
  drawChest(lid,true);drawChest(chestBase,false);
  function motes(parent,n){
    for(let i=0;i<n;i++){
      const star=dom(parent,"i","hunt-spark");
      star.style.cssText="left:"+(7+i*29%88)+"%;top:"+(17+i*41%77)+"%;animation-delay:-"+i*.28+"s";
    }
  }
  motes(sky,14);
  const choices=cards.map(([kind,title,effect],index)=>{
    const button=dom(row,"button","hunt-choice");
    button.type="button";
    button.dataset.kind=kind;
    button.style.setProperty("--i",index);
    const float=dom(button,"span","hunt-float");
    const flip=dom(float,"span","hunt-flip");
    const front=dom(flip,"span","hunt-front");
    const back=dom(flip,"span","hunt-back");
    stamp(back,["...y...","..ywy..",".ywwwy.","ywwtwwy",".ywwwy.","..ywy..","...y..."],"hunt-seal");
    const art=dom(front,"img","hunt-art");
    art.alt="";
    art.src="assets/world/hunt-"+kind+".webp";
    const rank=dom(front,"span","hunt-rank");
    dom(front,"strong","",title);
    const value=dom(front,"b","",effect+" ");
    const pct=dom(value,"span","");
    dom(front,"small","","10 分鐘");
    motes(front,5);
    button.onclick=()=>pick(index);
    const boon=dom(boons,"div","hunt-boon");
    boon.hidden=true;
    const img=dom(boon,"img","");img.src=art.src;img.alt="";
    const name=dom(boon,"span","");
    const left=dom(boon,"time","");
    return {kind,button,pct,rank,boon,name,effect,left};
  });
  function text(node,str){if(node.textContent!==str)node.textContent=str;}
  function rankOf(pct){return Math.min(3,Math.max(0,Math.floor((pct-3)/2)));}
  function format(seconds){return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");}
  let previous,deadline=0,ticker,waitingUntil=0,eventTimer,shown=false;
  const now=()=>performance.now();
  function tick(){
    const at=now();
    for(const c of choices){
      const sec=Math.max(0,Math.ceil((c.expiry-at)/1000));
      if(c.boon.hidden!==!sec)c.boon.hidden=!sec;
      if(sec)text(c.left,format(sec));
    }
    if(dialog.open){
      const sec=Math.max(0,Math.ceil((deadline-at)/1000));
      text(timer,format(sec));
      clock.classList.toggle("urgent",sec<=5);
      if(!sec && at>deadline+1000)close();
      if(waitingUntil && at>waitingUntil && sec){
        waitingUntil=0;
        dialog.classList.remove("hunt-sent");
      }
    }else if(previous?.phase==="chest"){
      text(wait,(previous.firstClear?"首通 · 撿取掉落後全隊回城　":"等待選擇祝福 · "+previous.waiting+" 人　")+format(Math.max(0,Math.ceil((deadline-at)/1000))));
    }else if(!choices.some(c=>c.expiry>at)){
      clearInterval(ticker);ticker=0;
    }
  }
  function reveal(){
    if(shown || !dialog.open)return;
    const keyboard=padActive || open.matches(":focus-visible");
    shown=true;
    dialog.classList.add("hunt-deal");
    row.hidden=false;
    open.disabled=true;
    text(heading,"選擇一項祝福");
    choices[0].button.focus({preventScroll:true});
    row.classList.toggle("hunt-keyboard",keyboard);
    gameAudio.chime("chest");
    setTimeout(()=>{if(shown && dialog.open)gameAudio.chime("flip");},370);
  }
  open.onclick=reveal;
  row.onpointermove=e=>{
    row.classList.remove("hunt-keyboard");
    const target=e.target.closest(".hunt-choice");
    if(target && target!==document.activeElement)target.focus({preventScroll:true});
  };
  function pick(i){
    if(!dialog.open || !shown || waitingUntil || now()>=deadline || !previous?.choices)return;
    const c=choices[i];
    waitingUntil=now()+2000;
    dialog.classList.add("hunt-sent");
    for(const option of choices)option.button.classList.toggle("chosen",c===option);
    chooseHuntCard(c.kind);
  }
  function navigate(step,accept){
    if(!dialog.open)return false;
    if(!shown){if(accept)reveal();return true;}
    if(step)row.classList.add("hunt-keyboard");
    const i=Math.max(0,choices.findIndex(c=>c.button===document.activeElement));
    if(step)choices[(i+3+step)%3].button.focus({preventScroll:true});
    else if(accept)pick(i);
    return true;
  }
  window.addEventListener("keydown",e=>{
    if(!dialog.open || e.altKey || e.metaKey || e.ctrlKey)return;
    e.stopImmediatePropagation();
    if(e.key==="Tab"){row.classList.add("hunt-keyboard");return;}
    e.preventDefault();
    if(e.repeat || e.isComposing)return;
    const i=numbers.indexOf(e.code);
    if(i>=0 && shown)pick(i);
    else navigate(e.key==="ArrowLeft"?-1:e.key==="ArrowRight"?1:0,e.key==="Enter"||e.code==="Space");
  },true);
  function pad(pressed){
    return navigate(pressed&(1<<14)?-1:pressed&(1<<15)?1:0,pressed&1);
  }
  function close(){
    if(!dialog.open)return;
    dialog.close();shown=false;
    suspendPad();
    canvas.focus({preventScroll:true});
  }
  function lordName(h){return (h.shiny?"異色・":"變異・")+(h.name || "領主");}
  function showChest(h){
    if(dialog.open)return;
    clear();suspendPad();
    waitingUntil=0;shown=false;
    dialog.classList.remove("hunt-sent","hunt-deal");
    open.disabled=false;row.hidden=true;
    text(heading,h.firstClear?"首通寶箱 · 倒數後全隊回城":lordName(h)+"的寶箱");
    for(const c of choices){
      const amount=h.choices[c.kind];
      const rank=rankOf(amount);
      c.button.dataset.rank=rank;
      c.button.classList.remove("chosen");
      text(c.pct,"+"+amount+"%");
      text(c.rank,ranks[rank]);
    }
    dialog.showModal();
    open.focus({preventScroll:true});
    gameAudio.chime("level");
    if(h.remaining<5000)reveal();
  }
  function flash(str){
    clearTimeout(eventTimer);
    text(msg,str||"");
    if(!str)return;
    gameAudio.chime("rare");
    eventTimer=setTimeout(()=>text(msg,""),2800);
  }
  let portraitId=null;
  function preparePortrait(id){
    if(id===portraitId)return;
    const tile=typeof storyMonsterSheet==="function" && storyMonsterSheet.portrait?.(id);
    const art=monsterSheets.get(id);
    const g=face.getContext("2d");
    g.clearRect(0,0,156,124);
    if(tile)g.drawImage(tile,0,0);
    else if(art?.naturalWidth)g.drawImage(art,18,24,156,124,0,0,156,124);
    face.hidden=!tile&&!art?.naturalWidth;
    crossed.hidden=!face.hidden;
    portraitId=face.hidden?null:id;
  }
  function update(h){
    const phase=h?.phase, boss=phase==="boss", chestTime=phase==="chest";
    const changed=previous?.round!==h?.round || previous?.phase!==phase;
    const omen=phase==="hunt" && h.count>=125;
    gameAudio.huntMusic(boss && h.hp!==0 ? "boss" : "");
    if(changed){
      flash(phase==="return"?"首通完成 · 回城結算中":"");
      close();
      root.dataset.phase=phase||"";
      root.hidden=!phase;
      meter.hidden=phase!=="hunt" && !boss;
      alert.hidden=phase!=="warning";
      if(phase==="warning"){
        preparePortrait(h.id);
        gameAudio.chime("danger");
        text(alertName,lordName(h));
      }
    }
    const stageName=omen?"omen":phase==="warning"||boss?phase:"";
    if(haze.dataset.stage!==stageName)haze.dataset.stage=stageName;
    if(phase==="hunt" || boss){
      const max=boss?(h.maxHp || 1):150;
      const num=boss?(h.hp ?? max):h.count;
      if(changed || (boss ? previous?.hp!==num : previous?.count!==num)){
        const pct=Math.min(100,100*num/(max||1));
        meter.setAttribute("aria-valuenow",num);
        meter.setAttribute("aria-valuemax",max);
        meter.setAttribute("aria-label",boss?lordName(h):"地圖狩獵");
        meter.classList.toggle("omen",omen);
        meter.classList.toggle("rare",!!(boss && h.shiny));
        text(label,boss?lordName(h):"地圖狩獵");
        text(total,num.toLocaleString());
        text(target,"/ "+max.toLocaleString());
        fill.style.width=ghost.style.width=pct+"%";
        for(const [n,tick] of ticks)tick.classList.toggle("done",num>=n);
        if(boss && changed){
          preparePortrait(h.id);
        }else if(!boss){face.hidden=true;crossed.hidden=false;portraitId=null;}
      }
      if(phase==="hunt" && h.event && h.event!==previous?.event)flash(h.event);
      if(omen && h.count>=140 && previous?.count<140)gameAudio.chime("omen");
    }
    if(chestTime){
      deadline=now()+h.remaining;
      wait.hidden=!!h.choices;
      if(h.choices && h.remaining>0)showChest(h);
      else close();
    }else if(!wait.hidden)wait.hidden=true;
    for(const c of choices){
      const buff=h?.buffs?.[c.kind];
      c.expiry=buff?.remaining?now()+buff.remaining:0;
      if(buff){
        text(c.name,c.effect+" +"+buff.pct+"%");
        if(+c.boon.dataset.rank!==rankOf(buff.pct))c.boon.dataset.rank=rankOf(buff.pct);
      }
    }
    if(previous?.choices && !h?.choices && h?.buffs){
      const c=choices.find(c=>c.kind===h.selected) || choices.find(c=>h.buffs[c.kind]?.remaining>(previous.buffs?.[c.kind]?.remaining||0));
      if(c)flash(c.name.textContent);
    }
    previous=h;
    if(!ticker && (chestTime || choices.some(c=>c.expiry)))ticker=setInterval(tick,200);
    tick();
  }
  return {update,pad,choosing:()=>dialog.open};
})();
function huntChoosing(){return huntUI.choosing();}
function updateHuntUI(h){huntUI.update(h);}
