"use strict";
window.studioActivities = (() => {
  const get = id=>document.getElementById(id);
  const names = {poll:"投票",wheel:"轉盤",raffle:"抽獎",queue:"排隊",billboard:"魚缸大字"};
  const sources = window.obsSources.activities;
  let selected=null;
  const status=get("coin-status"),master=get("coin-master");
  let state,busy=false,generation=0;
  async function api(body) {
    const res=await fetch("/admin/live-activities",body ? {method:"POST",headers:{"Content-Type":"application/json","X-Live-Shop":"1"},body:JSON.stringify(body)} : {cache:"no-store"});
    const data=await res.json().catch(()=>({}));
    if (!res.ok) throw Error(data.message || "讀取活動失敗，請確認登入狀態。");
    return data.data;
  }
  const rows = {};
  for (const [kind,title] of Object.entries(names)) {
    const row=document.createElement("div"),name=document.createElement("strong"),info=document.createElement("span");
    row.className="panel-head";name.textContent=title;row.append(name,info);
    function button(action,label) {
      const btn=document.createElement("button");btn.type="button";btn.className="btn ghost";btn.textContent=label;btn.disabled=true;
      btn.onclick=()=>send(kind,action);row.append(btn);return btn;
    }
    rows[kind]={info,toggle:button("toggle","開放購買")};
    if(kind==="raffle") rows[kind].draw=button("draw","抽出一位");
    if(kind==="queue") rows[kind].next=button("next","叫下一位");
    if(kind!=="billboard")rows[kind].fresh=button("new","開新一輪");
    const form=document.createElement("form");
    form.className="ticket-settings";
    function input(labelText,type) {
      const label=document.createElement("label"),field=document.createElement(type==="textarea"?"textarea":"input");
      label.textContent=labelText;if(type!=="textarea")field.type=type;field.required=true;
      field.setAttribute("aria-label",title+labelText);label.append(field);form.append(label);return field;
    }
    let purpose,question,options,prize,seconds,solidFee,gradientFee;
    if (kind==="billboard") {
      solidFee=input("單色加價（枚）","number");gradientFee=input("漸層加價（枚）","number");
      for(const fee of [solidFee,gradientFee]){fee.min=0;fee.step=1;}
      seconds=input("每則播出秒數","number");seconds.min=3;seconds.max=12;seconds.step=1;
    }
    if(kind==="poll"){
      question=input("題目","text");question.maxLength=80;question.placeholder="下一場要去哪裡？";
      options=input("選項（每行一項）","textarea");options.rows=4;options.placeholder="推進主線\n挑戰世界王";
    }
    if (kind==="wheel") {
      options=input("獎項（每行一項，等機率）","textarea");
      options.rows=5;options.placeholder="一起打副本\n指定下一首歌";
    }
    if (kind==="raffle") {
      prize=input("本輪獎品","text");prize.maxLength=80;prize.placeholder="例如：一張觀眾點歌券";
    }
    if (kind==="queue") {
      purpose=input("用途","text");purpose.maxLength=60;purpose.placeholder="例如：觀眾組隊打副本";
    }
    const description=input("給觀眾的說明（選填）","textarea");description.required=false;
    description.rows=2;description.maxLength=200;description.placeholder="例如：輪到你時請在聊天室回覆";
    const price=input("票價（枚）","number");price.min=1;price.step=1;
    const save=document.createElement("button");save.className="btn ghost";save.type="submit";
    save.textContent="儲存"+title+"設定";save.disabled=true;form.append(save);
    const editor=Object.assign(rows[kind],{price,purpose,question,options,prize,seconds,solidFee,gradientFee,description,save});
    form.oninput=()=>{editor.dirty=true;};
    form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;void send(kind,"settings");};
    const panel=document.createElement("div");panel.hidden=true;
    panel.append(row,form);editor.panel=panel;get("activity-editors").append(panel);
  }
  function preview(force=true){
    if(!selected)return;
    const url=new URL("/static/striped-fish/index.html",location.origin);
    url.searchParams.set("activity",selected==="raffle"?"winner":selected);
    url.searchParams.set("count","10");url.searchParams.set("boss","off");
    const row=rows[selected];
    url.searchParams.set("preview","1");
    if(selected==="billboard"){
      url.searchParams.set("effect","billboard");url.searchParams.set("boss","off");
      for(const color of ["#f8d273","#ff83bc"])url.searchParams.append("color",color);
      url.searchParams.set("seconds",row.seconds.value || "6");
    }
    if(row.question?.value.trim())url.searchParams.set("question",row.question.value.trim());
    if(row.options)for(const option of optionLines(row))url.searchParams.append("option",option);
    if(row.prize?.value.trim())url.searchParams.set("prize",row.prize.value.trim());
    if(row.purpose?.value.trim())url.searchParams.set("purpose",row.purpose.value.trim());
    const frame=get("activity-frame");
    frame.parentElement.classList.add("tank-preview");
    if(force || frame.src!==url.href)frame.src=url.href;
  }
  function optionLines(row){
    return row.options.value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
  }
  function setTab(kind){
    if(!Object.hasOwn(names,kind))kind=null;
    if(selected===kind)return;
    selected=kind;
    if(!kind){get("activity-frame").removeAttribute("src");return;}
    const title=names[kind],result=get("activity-result");
    get("activity-title").textContent=title+"管理";
    get("activity-frame").title=title+"效果預覽";
    result.textContent={poll:"查看即時票數 ↗",wheel:"開啟轉盤直播畫面 ↗",raffle:"查看本輪中獎者 ↗",queue:"查看完整排隊名單 ↗",billboard:"開啟直播魚缸 ↗"}[kind];
    result.href=kind==="queue"?"/static/live-coins/queue.html":kind==="raffle"?"/static/live-coins/raffle.html":"/static/striped-fish/index.html";
    get("copy-source").hidden=kind==="billboard";
    get("activity-result").closest("section").querySelector(".activity-all").hidden=kind==="billboard" || kind==="poll";
    get("copy-source").textContent="複製魚缸 OBS 網址";
    for(const [key,row] of Object.entries(rows))row.panel.hidden=key!==kind;
    for(const a of document.querySelectorAll("#view-activities .activity-tabs a")){
      if(a.hash==="#"+kind)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
    }
    status.textContent="";get("activity-outcome").textContent="";
    if(state)render();
    preview();
  }
  function render() {
    master.textContent=state.enabled?"全部暫停購買":"全部開放購買";
    master.disabled=busy;master.setAttribute("aria-pressed",String(state.enabled));
    if(selected==="poll" && state.poll){
      const total=state.pollVotes.reduce((a,b)=>a+b,0);
      get("activity-outcome").textContent=total?state.poll.options.map((v,i)=>v+" "+state.pollVotes[i]+" 票").join(" ／ ")+" · 共 "+total+" 票":"本輪 0 票";
    }else if(selected==="raffle")get("activity-outcome").textContent=state.raffle.winner?"本輪中獎者　"+state.raffle.winner:"尚未開獎 · "+state.raffleCount+" 人報名";
    else if(selected==="queue")get("activity-outcome").textContent=state.waiting.length?"下一位　"+state.waiting[0].name:"目前沒有人排隊";
    else get("activity-outcome").textContent="";
    for(const [kind,row] of Object.entries(rows)) {
      const r=state[kind];
      if(!r)continue;
      row.toggle.disabled=busy || !!r.winner || (kind==="poll" && !r.question);
      row.toggle.textContent=r.open?"暫停"+names[kind]:"開放"+names[kind];
      if(kind==="poll")row.toggle.textContent=r.open?"截止投票":"開放投票";
      if(row.fresh)row.fresh.disabled=busy || (kind==="poll" && r.open);
      if(row.seconds){row.seconds.disabled=busy;row.solidFee.disabled=busy;row.gradientFee.disabled=busy;}
      row.save.disabled=busy;row.price.disabled=busy;
      const pollLocked=kind==="poll" && state.pollVotes.some(Boolean);
      if(row.question){row.question.disabled=busy || pollLocked;row.price.disabled=busy || pollLocked;row.save.disabled=busy || pollLocked;}
      const locked=pollLocked || kind==="raffle" && (state.raffleCount>0 || !!r.winner);
      row.description.disabled=busy || locked;
      if(row.prize)row.prize.disabled=busy || locked;
      if(row.options)row.options.disabled=busy || pollLocked;
      if(row.purpose)row.purpose.disabled=busy;
      if(!row.dirty || row.original?.id!==r.id){
        if(row.seconds){row.seconds.value=r.seconds;row.solidFee.value=r.solidFee;row.gradientFee.value=r.gradientFee;}
        row.price.value=r.price;
        row.description.value=r.description;
        if(row.question)row.question.value=r.question;
        if(row.options)row.options.value=r.options.join("\n");
        if(row.prize)row.prize.value=r.prize;
        if(row.purpose)row.purpose.value=r.queueName;
        row.original=r;row.dirty=false;
      }
      const open=state.enabled && r.open;
      let label=open?"可購買":"暫停購買";
      if(kind==="raffle"){
        row.draw.disabled=busy || !!r.winner || !state.raffleCount;
        label+=r.winner?" · 得主 "+r.winner:" · "+state.raffleCount+" 人報名";
      }
      if(kind==="queue"){
        row.next.disabled=busy || !state.waiting.length;
        label+=" · "+state.waiting.length+" 人等候"+(state.waiting.length?" · 下一位 "+state.waiting[0].name:"");
      }
      row.info.textContent=label+" · "+r.price+" 枚"+(pollLocked?" · 已有付費投票，設定已鎖定":locked?" · 本輪已受理報名，獎品與說明已鎖定":"");
    }
  }
  async function load(){
    if(busy) return;
    const id=++generation;
    try{const data=await api();if(id===generation){state=data;render();if(selected && !rows[selected].dirty)preview(false);}}
    catch(e){if(id===generation)status.textContent=e.message;}
  }
  async function send(kind,action){
    if(busy || !state)return;
    if(action==="new" && !confirm("開始新一輪"+names[kind]+"？每位觀眾都能再次付費參加。"))return;
    const r=state[kind], row=rows[kind];
    let settings={};
    if(action==="settings"){
      if(row.original.price!==r.price || row.original.queueName!==r.queueName || row.original.contentRevision!==r.contentRevision){
        row.dirty=false;render();status.textContent="其他視窗已更新設定。請核對最新內容後再儲存。";return;
      }
      if(row.options){
        const options=optionLines(row);
        if(options.length<2 || options.length>12 || options.some(v=>v.length>24) || new Set(options).size!==options.length){
          status.textContent="請填 2 至 12 個不重複的選項，每項最多 24 個字。";row.options.focus();return;
        }
      }
      settings={question:row.question?.value,solidFee:row.solidFee?.valueAsNumber,gradientFee:row.gradientFee?.valueAsNumber,seconds:row.seconds?.valueAsNumber,options:row.options?optionLines(row):undefined,prize:row.prize?.value,
        description:row.description.value,previousContentRevision:r.contentRevision,price:row.price.valueAsNumber,queueName:row.purpose?.value,
        previousPrice:r.price,previousQueueName:r.queueName};
    }
    busy=true;++generation;render();
    try {
      state=await api({kind,action,open:!(kind==="all"?state.enabled:r.open),round:r?.id,entry:state.waiting[0]?.id,...settings});
      if(action==="settings")row.dirty=false;
      status.textContent="已更新";
    } catch(e){status.textContent=e.message;}
    finally{busy=false;render();void load();}
  }
  master.onclick=()=>send("all","toggle");
  async function copy(path){const url=new URL("/static/"+path,location.origin).href;try{await navigator.clipboard.writeText(url);status.textContent="已複製 OBS 網址";}catch{status.textContent=url;}}
  get("activity-replay").onclick=preview;
  get("copy-source").onclick=()=>copy("striped-fish/index.html");
  get("copy-coin-overlay").onclick=()=>copy("striped-fish/index.html");
  setInterval(()=>{if(!document.hidden && !get("studio-shell").hidden && selected)void load();},2500);
  return {load,setTab,sources};
})();
