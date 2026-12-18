"use strict";
(()=>{
  const dialog=el("activities"), opener=el("open-activities"), status=el("activity-status"), feedback=el("activity-message");
  const loginButton=el("activity-login");
  const compose=el("billboard-compose"), message=el("billboard-text"), sample=createFishBillboard(el("billboard-preview"));
  const messageText=()=>message.value.normalize("NFC").replace(/\s+/gu," ").trim();
  const palette=el("billboard-palette"), first=el("ink-first"), last=el("ink-last");
  const gradientMode=palette.querySelector('input[value="2"]');
  const presets=[
    ["初雪鈴光","#9edcff","#e9c8ff"],
    ["冬青聖夜","#80e4b4","#ffda83"],
    ["草莓奶霜","#ff91ae","#ffe6b5"],
    ["薔薇暮色","#ffc17a","#db91f4"],
    ["極光夜遊","#79ebdc","#929cff"],
    ["冬日爐火","#ffdf79","#ff8175"]
  ].map(([name,start,end])=>{
    const button=node("button",name,"gradient-swatch");
    button.type="button";
    button.style.setProperty("--swatch","linear-gradient(90deg,"+start+","+end+")");
    button.onclick=()=>{
      gradientMode.checked=true;
      first.value=start;
      last.value=end;
      updateDraft();
    };
    el("gradient-presets")?.append(button);
    return {button,start,end};
  });
  function colors(){return [first.value,last.value].slice(0,Number(palette.querySelector(":checked").value));}
  function messagePrice(r){return r.price+([0,r.solidFee,r.gradientFee][colors().length] ?? 0);}
  function showSample(){
    const text=messageText();
    el("billboard-count").textContent=Array.from(text).length+" / 32";
    const ink=colors();
    first.parentElement.hidden=ink.length<1;last.parentElement.hidden=ink.length<2;
    el("first-color-label").textContent=ink.length===2?"起始色":"文字色";
    for(const {button,start,end} of presets){
      button.setAttribute("aria-pressed",String(ink[0]===start && ink[1]===end));
    }
    sample.show(text || message.placeholder,wallet?.name || "請記得登入",ink);
  }
  function updateDraft(){
    quote=null;
    feedback.textContent="";
    showSample();
    if(current)render();
  }
  palette.oninput=message.oninput=updateDraft;
  const descriptions={poll:["直播投票","每人每輪一票。","票"],billboard:["魚缸大字","把你的留言播在魚缸裡。","字"],wheel:["轉盤","轉出專屬於你的直播特效。","✺"],raffle:["抽獎","報名這一輪，等主播抽出得主。","✧"],queue:["排隊","依報名順序加入直播隊伍。","≋"]};
  let current,quote,busy=false,version=0;
  const buttons={}, detailsByKind={};
  const tabs=[...dialog.querySelectorAll("[data-kind]")];
  const ballot=el("poll-ballot"),choices=el("poll-options");
  let ballotVersion="",choice=null;
  function renderBallot(poll,receipt,available){
    const signature=JSON.stringify([poll.id,poll.contentRevision,current.key]);
    if(signature!==ballotVersion){
      ballotVersion=signature;
      choice=null;
      el("poll-question").textContent=poll.question || "等主播出題";
      choices.replaceChildren(...poll.options.map((option,i)=>{
        const label=node("label"),radio=node("input");
        radio.type="radio";radio.name="poll-choice";radio.value=option;
        radio.onchange=()=>{choice=option;quote=null;feedback.textContent="";render();};
        const remaining=poll.options.length-3*Math.floor(i/3);
        const lane=remaining===1?1:remaining===2 && i%3===1?2:i%3;
        label.style.gridColumn=String(lane+1);
        label.append(radio,document.createTextNode(["左","中","右"][lane]+" · "+option));
        return label;
      }));
    }
    ballot.disabled=busy || !available;
    for(const input of choices.querySelectorAll("input"))input.checked=input.value===(receipt?.choice ?? choice);
  }
  const chestPanel=el("chest-ballot"), chestRows=el("chest-choices");
  const lanes=["左","中","右"];
  let chestVersion="";
  function drawChest(){
    if(selected!=="chest")return;
    const c=current.chest, receipt=current.mine.chest;
    const seconds=c?Math.max(0,Math.ceil((c.endsAt-current.now)/1000)):0;
    el("chest-clock").textContent=c?c.mark.toLocaleString()+" m · 剩 "+seconds+" 秒":"魚群每游 3,000 公尺會遇到寶箱";
    const signature=JSON.stringify([c?.id,receipt?.id,current.key,!!seconds,current.present,current.board.enabled,busy]);
    if(signature===chestVersion)return;
    chestVersion=signature;
    chestRows.replaceChildren();
    if(!c)return;
    const voted=receipt?.round===c.id;
    c.options.forEach((reward,i)=>{
      const b=node("button"), img=node("img"),label=node("span"),price=node("strong",
        voted?(receipt.choice===i?"已投票":"—"):"投 1 枚");
      img.src="/static/striped-fish/chest.png";img.alt="";
      label.append(node("b",lanes[i]+"箱 · "+reward.name),node("small",reward.detail));
      b.type="button";b.append(img,label,price);
      b.disabled=busy || voted || !seconds || !current.key || !current.present || !current.board.enabled;
      b.onclick=async()=>{
        if(busy || !current.chest || current.chest.id!==c.id)return;
        busy=true;++version;render();
        try{
          await api("/activities",{kind:"chest",round:c.id,key:current.key,choice:i,price:1});
          feedback.textContent="已投"+lanes[i]+"箱 · 已付 1 枚直播金幣";await refresh();
        }catch(e){feedback.textContent=e.message;}
        finally{busy=false;await load();}
      };
      chestRows.append(b);
    });
  }
  let selected="wheel";
  function showTab(kind){
    compose.hidden=kind!=="billboard";if(!compose.hidden)showSample();
    ballot.hidden=kind!=="poll";
    chestPanel.hidden=kind!=="chest";
    selected=kind;quote=null;feedback.textContent="";cancel.hidden=true;
    for(const tab of tabs)tab.setAttribute("aria-pressed",String(tab.dataset.kind===kind));
    for(const [key,button] of Object.entries(buttons))button.closest("article").hidden=key!==kind;
    if(current)render();
  }
  for(const tab of tabs)tab.onclick=()=>showTab(tab.dataset.kind);
  for(const [kind,[title,description,glyph]] of Object.entries(descriptions)){
    const row=node("article",null,"activity-row"),mark=node("span",glyph,"activity-mark"),details=node("div");
    mark.setAttribute("aria-hidden","true");details.append(node("h3",title),node("small",description));
    detailsByKind[kind]=details.querySelector("small");
    if(kind==="raffle"){
      const link=node("a","查看中獎者 ↗");link.href="raffle.html";link.target="_blank";link.rel="noopener";link.style.cssText="display:block;color:#f1d495;font-size:.85em";details.append(link);
    }
    const button=node("button","讀取中");button.disabled=true;button.onclick=()=>select(kind);
    row.hidden=kind!==selected;buttons[kind]=button;row.append(mark,details,button);el("activity-items").append(row);
  }
  const cancel=node("button","取消參加");cancel.hidden=true;cancel.onclick=()=>{quote=null;render();};
  feedback.before(cancel);
  function render(){
    const {board,live,present,key,mine}=current;
    loginButton.hidden=!!key;
    status.textContent=!live?"收播中，開播後可參加。":!board.enabled?"主播已暫停互動購買。":!key?"登入聊天室帳號後即可確認參加資格。":!present?"請在當場直播聊天室留一句話，20 分鐘內可參加。":selected==="billboard"?"在場中 · 播完後可再次購買":"在場中 · 每項每輪可參加一次";
    for(const [kind,button] of Object.entries(buttons)){
      const r=board[kind];if(!r){button.disabled=true;continue;}
      const isMessage=kind==="billboard", last=mine[kind];
      const price=isMessage?messagePrice(r):r.price;
      if(isMessage){
        el("solid-fee").textContent="+"+r.solidFee+" 枚";
        el("gradient-fee").textContent="+"+r.gradientFee+" 枚";
      }
      const receipt=isMessage ? (last?.endsAt>current.now ? last : null) : (last?.round===r.id ? last : null);
      const available=live && present && key && board.enabled && r.open && !receipt;
      const description=kind==="queue"?(receipt ? receipt.queueName ?? "直播排隊" : r.queueName):descriptions[kind][1];
      let content=description;
      if(kind==="poll"){
        renderBallot(r,receipt,available);
        content=receipt?"你投給了「"+receipt.choice+"」":"每人每輪一票，送出後無法更改。";
      }
      if(kind==="wheel")content="等機率獎項："+(receipt?.options || r.options || board.wheelResults).join("、");
      if(kind==="raffle")content="本輪獎品："+(receipt?.prize || r.prize || "直播抽獎");
      if(isMessage)content="在魚缸內滿版播放 "+r.seconds+" 秒";
      const note=receipt ? receipt.description : r.description;
      detailsByKind[kind].textContent=[content,note,(receipt ? "已付 "+(receipt.price ?? 1) : price)+" 枚"].filter(Boolean).join(" · ");
      if(quote?.kind===kind && (!available || quote.key!==key || quote.round!==r.id ||
          (isMessage && quote.previousId!==(last?.id ?? null)) || quote.contentRevision!==r.contentRevision || quote.price!==price || quote.queueName!==r.queueName)){
        quote=null;
        feedback.textContent="活動已更新，請重新確認。";
      }
      const size=Array.from(messageText()).length;
      button.disabled=busy || !available || (kind==="poll" && !choice) || (isMessage && (!size || size>32));
      button.textContent=receipt && kind==="poll"?"已投票":receipt && isMessage?(receipt.startsAt>current.now?"等候播出":"播出中"):receipt?(receipt.result || (kind==="queue"?(receipt.called?"已叫號":"已排隊"):"已報名")):
        !r.open || !board.enabled?"暫停購買":quote?.kind===kind?"確認花 "+price+" 枚":(isMessage?"購買":kind==="poll"?"投票":"參加")+" · "+price+" 枚";
    }
    drawChest();
    palette.disabled=busy;message.disabled=busy;cancel.textContent=selected==="billboard"?"取消購買":"取消參加";
    cancel.hidden=!quote;cancel.disabled=busy;
  }
  async function load(){
    if(!dialog.open || busy || document.hidden)return;
    const req=++version;
    try{const data=await api("/activities");if(req!==version)return;current=data;render();}
    catch(e){if(req===version){quote=null;current=null;chestVersion="";chestRows.replaceChildren();status.textContent=e.message;cancel.hidden=true;for(const b of Object.values(buttons))b.disabled=true;}}
  }
  async function select(kind){
    if(!current || busy)return;
    feedback.textContent="";
    if(quote?.kind!==kind){const r=current.board[kind];quote={kind,round:r.id,key:current.key,price:r.price,queueName:r.queueName,contentRevision:r.contentRevision};
      if(kind==="poll")quote.choice=choice;
      if(kind==="billboard")Object.assign(quote,{message:messageText(),colors:colors(),price:messagePrice(r),requestId:crypto.randomUUID(),previousId:current.mine.billboard?.id ?? null});
      render();return;}
    busy=true;++version;render();
    try{const {receipt}=await api("/activities",quote);if(kind==="billboard"){message.value="";showSample();}
      feedback.textContent=kind==="poll"?"已投給「"+receipt.choice+"」，已付 "+receipt.price+" 枚。":kind==="billboard"?"已付 "+receipt.price+" 枚，留言將在魚缸播出。":receipt.result?"轉盤結果 · "+receipt.result:"已參加"+descriptions[kind][0]+"。";await refresh();}
    catch(e){feedback.textContent=e.message;}
    finally{busy=false;quote=null;await load();}
  }
  loginButton.onclick=()=>login(loginButton);
  opener.onclick=()=>{dialog.showModal();feedback.textContent="";void load();};
  if(["#billboard","#poll","#chest"].includes(location.hash)){opener.click();showTab(location.hash.slice(1));}
  dialog.onclose=()=>{quote=null;++version;opener.focus();};
  setInterval(load,2000);document.addEventListener("visibilitychange",load);
})();
