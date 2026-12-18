// O opens one game window. Preferences live on this device, identities on the server.
function optionArt(add,parent,name) {
  if(name==="controller"){
    const pad=add("span","",parent,"option-art controller-art");
    pad.setAttribute("aria-hidden","true");
    return pad;
  }
  const art=add("img","",parent,"option-art");
  art.src=name.includes("/")?name:"assets/skill-icons/"+name+".webp";
  art.alt="";
  art.draggable=false;
  return art;
}
function settingsPanel(ui) {
  const {add,btn,body,state,showPanel}=ui;
  const choices=[
    ["keys","鍵位","assets/world/hud-settings.webp"],
    ["pad","手把","controller"],
    ["audio","聲音","bard_battle_anthem"],
    ["effects","效果","mage_mana_burst"],
    ["account","帳號",actorPortrait()]
  ];
  const current=state.tab??="keys";
  const tabs=add("div","",body,"option-tabs");
  tabs.setAttribute("role","tablist");
  tabs.setAttribute("aria-label","遊戲設定");
  const pane=add("div","",body,"option-page");
  pane.id="option-view";
  pane.dataset.page=current;
  pane.setAttribute("role","tabpanel");
  pane.setAttribute("aria-labelledby","tab-"+current);
  function select(key,keyboard=false){
    if(state.tab===key)return;
    listening=null;
    state.tab=key;
    body.scrollTop=0;
    showPanel();
    if(keyboard)byId("tab-"+key)?.focus({preventScroll:true});
  }
  choices.forEach(([key,label,img],i)=>{
    const tab=btn("",()=>select(key),tabs);
    tab.id="tab-"+key;
    tab.setAttribute("role","tab");
    tab.setAttribute("aria-selected",String(key===current));
    tab.setAttribute("aria-controls",pane.id);
    tab.tabIndex=key===current?0:-1;
    tab.onkeydown=e=>{
      if(!["ArrowLeft","ArrowRight"].includes(e.code) || !tab.matches(":focus-visible"))return;
      e.preventDefault();e.stopPropagation();
      if(!e.repeat && e.code.startsWith("Arrow"))
        select(choices[(i+choices.length+(e.code==="ArrowRight"?1:-1))%choices.length][0],true);
    };
    optionArt(add,tab,img);
    add("span",label,tab);
  });
  if(current==="keys")return controlsPanel({...ui,body:pane});
  if(current==="pad"){
    const banner=add("div","",pane,"option-scene pad-scene");
    optionArt(add,banner,"controller");
    const status=add("div","",pane,"pad-options");
    gamepadSettings(status);
    banner.append(byId("pad-status"));
    btn("還原手把",()=>{
      padBindings={...padDefaults};
      try{localStorage.setItem(padKey,JSON.stringify(padBindings));}catch{notice("僅本次生效");}
      refreshControls();showPanel();
    },pane,"option-reset");
    return;
  }
  if(current==="audio")return soundSettings(ui,pane);
  if(current==="effects")return effectSettings(ui,pane);
  accountSettings(ui,pane);
}
const previousLevel={music:35,effects:25};
function soundSettings({add,btn},pane){
  const scene=add("div","",pane,"option-scene music-scene");
  const notes=add("div","",scene,"music-bars");
  if(reducedFlash.matches)notes.classList.add("calm");
  notes.setAttribute("aria-hidden","true");
  for(let i=0;i<17;i++)add("i","",notes).style.setProperty("--beat",String((i*7)%13));
  const controls=[];
  for(const [key,name,img] of [["music","背景音樂","bard_waltz"],["effects","遊戲音效","bard_crescendo"]]){
    const row=add("div","",pane,"volume-strip");
    optionArt(add,row,img);
    const label=add("label",name,row);
    const slider=add("input","",row);
    slider.type="range";slider.min=0;slider.max=100;slider.step=1;
    slider.id="option-"+key;label.htmlFor=slider.id;
    const output=add("output","",row);
    output.htmlFor=slider.id;
    const mute=btn("",()=>set(gameAudio.levels[key]?0:previousLevel[key]),row,"option-mute");
    function update(v){
      if(v)previousLevel[key]=v;
      slider.value=v;
      slider.style.setProperty("--level",v+"%");
      output.textContent=v+"%";
      mute.textContent=v?"靜音":"開啟";
      mute.setAttribute("aria-label",name+mute.textContent);
      mute.setAttribute("aria-pressed",String(v===0));
      notes.classList.toggle("silent",!gameAudio.levels.music);
    }
    function set(v){gameAudio.setLevel(key,v);update(v);}
    slider.oninput=()=>set(slider.valueAsNumber);
    slider.onkeydown=e=>{if(["ArrowLeft","ArrowRight","ArrowDown","ArrowUp","Home","End"].includes(e.code))e.stopPropagation();};
    if(key==="effects")slider.onchange=()=>gameAudio.effect("pickup-pearl.wav");
    update(gameAudio.levels[key]);controls.push(set);
  }
  const line=add("div","",pane,"option-line");
  for(const [name,fn,art] of [["試聽攻擊",()=>gameAudio.weaponAttack(equippedFamily()),"swordsman_crescent"],
    ["試聽拾取",()=>gameAudio.effect("pickup-pearl.wav"),"assets/world/hud-bag.webp"]]){
    const b=btn(name,fn,line);b.prepend(optionArt(add,b,art));
  }
  btn("還原音量",()=>{controls[0](35);controls[1](25);},line,"option-reset");
}
function effectSettings({add,btn,showPanel},pane){
  const layout=add("div","",pane,"effect-layout");
  const stage=add("div","",layout,"option-scene option-arena");
  const demo=add("canvas","",stage);
  demo.width=768;demo.height=480;demo.setAttribute("aria-hidden","true");
  const panel=add("div","",layout,"effect-switches");
  const context=demo.getContext("2d");
  const art=heldSheet(equippedFamily());
  const female=playerTemplate()==="female";
  let run=0;
  function render(hit=false){
    const generation=++run;
    const started=performance.now();
    const {width,height,columns,density,footX,footY}=heldTile;
    const sw=width*density,sh=height*density;
    function paint(now){
      if(!demo.isConnected || run!==generation || !art.naturalWidth)return;
      const t=Math.max(0,now-started),soft=reducedFlash.matches;
      const elapsed=t-245,beat=!hit?0:t<100?1:t<245?2:t<350?3:t<510?4:0;
      const cel=[4,8,9,10,11][beat];
      const offset=hit && impactShake && !soft && elapsed>=0 && elapsed<190 ?
        hitKick(elapsed/1000)*demo.width/demo.clientWidth:0;
      context.clearRect(0,0,demo.width,demo.height);
      function pose(wire,dx,alpha){
        const tile=female?femaleRows[wire]:wire;
        context.globalAlpha=alpha;
        context.drawImage(art,tile%columns*sw,Math.floor(tile/columns)*sh,sw,sh,
          308+offset+dx-footX*4,405-footY*4,width*4,height*4);
      }
      if(beat===3 && visualPreferences.echo && !soft)pose(9,-24,.18);
      pose(cel,0,1);
      if(hit && elapsed>=0 && elapsed<190){
        const u=elapsed/190;
        context.save();context.translate(505+offset,285);
        context.globalAlpha=1-u;
        context.fillStyle="#fff7bd";context.shadowBlur=12;context.shadowColor="#ff9329";
        for(let i=0;i<8;i++){
          context.rotate(Math.PI/4);
          context.fillRect(-3,4,6,26);
          if(!soft && visualPreferences.sparks)context.fillRect(-4,46+u*(75+i%3*16),8,14);
        }
        context.restore();
      }
      if(hit && t<530)requestAnimationFrame(paint);
    }
    paint(started);
  }
  art.decode().then(()=>{if(!run)render()}).catch(()=>{});
  const play=btn("試看打擊",()=>render(true),stage,"preview-hit");
  play.setAttribute("aria-label","試看打擊效果");
  function persist(){impactPulse=null;if(!persistControls())notice("僅本次生效");}
  const switches=[];
  function sync(){
    for(const {button,key,indicator} of switches){
      const on=key==="calm"?reducedFlash.matches:!reducedFlash.matches && (key==="shake"?impactShake:visualPreferences[key]);
      button.disabled=key==="calm"?systemCalm.matches:reducedFlash.matches;
      button.setAttribute("aria-checked",String(on));
      indicator.textContent=on?"開":"關";
    }
  }
  for(const [key,name,icon] of [["shake","命中震動","dwarf_quake_strike"],["echo","攻擊殘影","rogue_shadow_step"],
      ["sparks","普攻火花","archer_blast_arrow"],["calm",systemCalm.matches?"減少動態（系統）":"減少動態","mage_focus"]]){
    const button=btn("",()=>{
      if(key==="shake")impactShake=!impactShake;
      else visualPreferences[key]=!visualPreferences[key];
      persist();sync();render(true);
    },panel,"effect-toggle");
    button.setAttribute("role","switch");button.setAttribute("aria-label",name);button.dataset.option=key;
    optionArt(add,button,icon);add("b",name,button);
    const indicator=add("span","",button);
    switches.push({button,key,indicator});
  }
  sync();
  btn("還原效果",()=>{
    impactShake=true;Object.assign(visualPreferences,{echo:true,sparks:true,calm:false});
    persist();showPanel();
  },panel,"option-reset");
}


// Send credentials only to same-origin APIs. Never store the link proof in a save.
async function settingsRequest(path,body,discord){
  const headers={Authorization:"Bearer "+accountAuth};
  if(discord)headers["X-Discord-Authorization"]="Bearer "+discord;
  if(body)headers["Content-Type"]="application/json";
  const response=await fetch(path,{method:body?"POST":"GET",headers,credentials:"same-origin",
    cache:"no-store",redirect:"error",body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(18000)});
  const v=await response.json().catch(()=>null);
  if(!response.ok || !v)throw Error(v?.error?.message || v?.message || (typeof v?.error==="string" && v.error) || "連線失敗，請稍後重試");
  return v.data??v;
}
async function verifiedDiscord(again,active){
  const original=dcToken();
  if(original && !again)return original;
  const popup=open("/api/auth/discord/login?returnTo=%2Fauth%2Fdiscord%2Fcallback","otonashi-discord","popup,width=550,height=720");
  if(!popup)throw Error("請允許 Discord 登入視窗");
  const end=Date.now()+300000;
  while(Date.now()<end && active()){
    await new Promise(resolve=>setTimeout(resolve,450));
    const token=dcToken();
    if(token && token!==original){popup.close();return token;}
    if(popup.closed)break;
  }
  throw Error("尚未完成 Discord 登入");
}
async function finishGuestLink(target){
  if(changingSession || accountBusy || cloudHalted || guildTrialActive() || hero.downed)
    throw Error("請先完成目前操作、復活或結束試用");
  const token=dcToken();
  if(!token)throw Error("請重新驗證 Discord");
  changingSession=true;
  const main=document.querySelector("main");
  main.inert=true;
  clear();
  try{
    save();await flushCloud();
    const result=await settingsRequest(accountPath,{op:"linkDiscord",session:cloudSession,
      rev:cloudRevision,confirm:target.id},token);
    if(!result.linked)throw Error("未收到綁定確認，請重新登入核對");
    cloudHalted=true;
    closePeers();
    try{
      if(dcToken()===token)sessionStorage.setItem(resumeKey,JSON.stringify({id:target.id,kind:"dc"}));
    }catch{}
    location.reload();
  }finally{
    if(!cloudHalted){changingSession=false;main.inert=false;}
  }
}
function accountSettings({add,btn,state},pane){
  const guest=cloudIdentity.guest;
  const banner=add("div","",pane,"option-scene profile-scene");
  const portrait=optionArt(add,banner,actorPortrait());
  portrait.classList.add("profile-medal");
  const info=add("div","",banner);
  add("b",hero.name,info);
  add("span","Lv."+hero.level+"　"+jobTitle(),info);
  add("span",guest?"訪客":"Discord · "+cloudIdentity.name,banner,"login-badge");
  const actions=add("div","",pane,"link-choices");
  const status=add("p","",pane,"link-status");
  status.setAttribute("role","status");
  const active=()=>pane.isConnected && state.tab==="account";
  const message=text=>{if(active())status.textContent=text};
  const card=(platform,name,description)=>{
    const host=add("div","",actions,"link-card "+platform);
    const icon=add("span","",host,"link-logo");
    icon.setAttribute("aria-hidden","true");
    const labels=add("div","",host);
    add("b",name,labels);
    const hint=add("small",description,labels);
    const tools=add("div","",host,"link-tools");
    return {host,hint,tools};
  };
  let pending=false;
  async function perform(work){
    if(pending)return;
    pending=true;actions.inert=true;
    try{await work();}catch(e){message(e.name==="TimeoutError"?"請求逾時，請重新登入核對狀態":e.message);}
    finally{pending=false;actions.inert=false;}
  }
  if(guest){
    const {tools,hint}=card("discord","Discord","將本帳號所有角色綁定至 Discord");
    const show=()=>{
      tools.replaceChildren();
      hint.textContent="下次用 Discord 登入即可接續這個角色";
      btn("綁定 Discord",()=>preview(false),tools,"link-go");
      message("僅綁定《音無物語》。綁定後可連結 YouTube 和 Twitch。");
    };
    const preview=again=>perform(async()=>{
      message("正在核對 Discord 帳號…");
      const token=await verifiedDiscord(again,active);
      if(!active())return;
      let target;
      try{
        ({target}=await settingsRequest(accountPath,{op:"linkPreview",session:cloudSession},token));
      }catch(error){
        if(active()){
          tools.replaceChildren();
          hint.textContent="請核對要綁定的帳號";
          btn("取消",show,tools);
          btn("更換帳號",()=>preview(true),tools,"link-go");
        }
        throw error;
      }
      if(!active())return;
      if(!target?.id)throw Error("無法核對帳號");
      tools.replaceChildren();
      hint.textContent=target.name+" · ID 末六碼 "+target.id.slice(-6);
      message("確認後將結束訪客登入，往後請用此 Discord 帳號登入。此操作無法自行解除。");
      btn("取消",show,tools);
      btn("更換帳號",()=>preview(true),tools);
      btn("確認綁定",()=>perform(async()=>{
        message("正在保存角色並綁定…");await finishGuestLink(target);
      }),tools,"link-go");
    });
    show();
    return;
  }
  const channels={
    youtube:card("youtube","YouTube","正在查詢…"),
    twitch:card("twitch","Twitch","正在查詢…")
  };
  const footer=add("div","",pane,"option-line");
  const codePane=add("div","",pane,"stream-code");
  function displayCode(code){
    codePane.replaceChildren();
    if(!code || code.expires<=Date.now()){state.streamCode=null;return;}
    const command=add("code",code.command,codePane);
    btn("複製",async()=>{
      try{await navigator.clipboard.writeText(command.textContent);message("已複製，請到 YouTube 直播聊天室送出");}
      catch{message("請選取並複製左側指令");}
    },codePane);
    add("small","在 YouTube 直播聊天室送出 · "+new Date(code.expires).toLocaleTimeString("zh-TW",{hour:"2-digit",minute:"2-digit",hour12:false})+" 到期",codePane);
    const url=code.url;
    if(/^https:\/\/(?:www\.)?(?:youtube\.com|youtu\.be)\//i.test(url||"")){
      const link=add("a","開啟直播",codePane);
      link.href=url;link.target="_blank";link.rel="noopener noreferrer";
    }
    setTimeout(()=>{if(active() && state.streamCode===code)displayCode(null)},Math.max(0,code.expires-Date.now())+30);
  }
  async function youtube(){
    const v=await settingsRequest("/api/me/stream-bind-code",{});
    if(!active())return;
    if(!v.command)throw Error("無法取得直播綁定碼");
    displayCode(state.streamCode={command:v.command,url:v.youtubeUrl,expires:Date.now()+(v.expiresInMinutes||10)*60000});
    message("送出指令後按「更新狀態」確認綁定。");
  }
  async function twitch(){
    const popup=open("about:blank","_blank","popup,width=500,height=720");
    if(!popup)throw Error("請允許 Twitch 授權視窗");
    try{
      const result=await settingsRequest("/api/me/stream-auth/state",{provider:"twitch"});
      if(!result.state || !active())throw Error("授權已取消");
      const start="/api/stream-auth/start?provider=twitch&state="+encodeURIComponent(result.state);
      message("請在 Twitch 視窗完成授權");
      popup.location.replace(start);
      const until=Date.now()+300000;
      const done=e=>{
        if(e && (e.origin!==location.origin || e.source!==popup || e.data?.type!=="otonashi-stream-auth"))return;
        clearInterval(timer);window.removeEventListener("message",done);
        if(active())perform(refresh);
      };
      const timer=setInterval(()=>{if(!active() || popup.closed || Date.now()>until)done()},800);
      window.addEventListener("message",done);
    }catch(e){popup.close();throw e;}
  }
  async function refresh(){
    message("正在更新直播綁定…");
    let bindings;
    try{
      ({bindings}=await settingsRequest("/api/me/bindings"));
      if(!Array.isArray(bindings))throw Error("綁定資料暫時無法讀取");
    }catch(error){
      for(const {tools,hint,host} of Object.values(channels)){
        tools.replaceChildren();
        host.classList.remove("linked");
        hint.textContent="暫時無法查詢，請按「更新狀態」";
      }
      throw error;
    }
    if(!active())return;
    cloudIdentity.streamLinked=bindings.length>0;
    for(const [key,{tools,hint,host}] of Object.entries(channels)){
      const match=bindings.find(row=>row.platform===key);
      host.classList.toggle("linked",!!match);
      hint.textContent=match?.displayName || (match?"已綁定":key==="youtube"?"直播聊天室驗證":"登入 Twitch 授權");
      tools.replaceChildren();
      if(match)add("strong","✓ 已綁定",tools);
      else btn(key==="youtube"?"取得綁定碼":"綁定 Twitch",()=>perform(key==="youtube"?youtube:twitch),tools,"link-go");
    }
    displayCode(channels.youtube.host.classList.contains("linked")?null:state.streamCode);
    message("");
  }
  btn("更新狀態",()=>perform(refresh),footer,"option-reset");
  perform(refresh);
}

