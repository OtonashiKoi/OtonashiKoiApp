"use strict";
(()=>{
  const get=id=>document.getElementById(id),stage=get("stage"),panel=get("event"),wheel=get("wheel");
  const params=new URLSearchParams(location.search),view=params.get("view"),demo=params.get("preview")==="1";
  const showQueue=view!=="wheel",showWheel=view!=="queue";
  const accepts=kind=>view==="wheel"?kind==="wheel":view==="queue"?["queue","called"].includes(kind):true;
  if(view==="wheel" || view==="queue")document.title=(view==="wheel"?"轉盤效果":"排隊與叫號")+"｜音無樂園 OBS";
  const titles={wheel:"直播轉盤",raffle:"加入抽獎",winner:"本輪抽獎得主",queue:"加入隊伍",called:"輪到你了"};
  const defaults=["泡泡雨","珊瑚花火","星光潮汐"];
  const colors=["#38716b","#92505e","#54477f","#916039","#38687c","#655683"];
  function drawWheel(options){
    const slice=360/options.length;
    wheel.style.background=options.length===1?colors[0]:"conic-gradient(from "+(-slice/2)+"deg,"+
      options.map((_,i)=>colors[i%colors.length]+" "+(i*slice)+"deg "+((i+1)*slice)+"deg").join(",")+")";
    wheel.replaceChildren(...options.map((value,i)=>{
      const slot=document.createElement("span");
      slot.style.transform="rotate("+(i*slice)+"deg)";
      const limit=options.length>6?2:5;
      const chars=Array.from(value);
      slot.textContent=chars.length>limit?chars.slice(0,limit).join("")+"…":value;
      return slot;
    }));
  }
  let instance,cursor,playing=false,pending=[],generation=0,failedAt=0;
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function clear(){
    ++generation;playing=false;pending=[];stage.hidden=true;panel.hidden=true;get("particles").replaceChildren();
  }
  function spray(result){
    const box=get("particles");box.dataset.style=result;
    for(let i=0;i<30;i++){
      const particle=document.createElement("i"),angle=i*2*Math.PI/30;
      particle.style.setProperty("--x",Math.cos(angle)*(110+Math.random()*180)+"px");
      particle.style.setProperty("--y",Math.sin(angle)*(90+Math.random()*140)+"px");
      particle.style.setProperty("--color",result==="珊瑚花火"?"#ff9a83":"#fff1aa");
      particle.style.setProperty("--delay",(Math.random()*.35)+"s");
      box.append(particle);
    }
  }
  async function play(){
    if(playing)return;playing=true;
    const token=generation;
    while(pending.length && generation===token){
      const e=pending.shift();panel.hidden=false;
      get("label").textContent=[titles[e.kind],e.queueName || e.prize].filter(Boolean).join(" · ");get("name").textContent=e.name;
      get("result").textContent="";get("particles").replaceChildren();get("wheel-wrap").hidden=e.kind!=="wheel";
      if(e.kind==="wheel"){
        const options=e.options?.length?e.options:defaults;
        drawWheel(options);
        const ms=matchMedia("(prefers-reduced-motion: reduce)").matches?50:1850;
        wheel.style.transition="none";wheel.style.transform="rotate(0deg)";wheel.getBoundingClientRect();
        wheel.style.transition="transform "+ms+"ms cubic-bezier(.12,.66,.18,1)";
        wheel.style.transform="rotate("+(1440-360/options.length*Math.max(0,options.indexOf(e.result)))+"deg)";
        await delay(ms);if(generation!==token)return;
        get("result").textContent=e.result;spray(e.result);
      }else if(e.kind==="winner")spray("星光潮汐");
      await delay(pending.length>5?1000:2700);if(generation!==token)return;
      if(!demo || pending.length)panel.hidden=true;
    }
    playing=false;
  }
  function queue(names,purposes=[],title="直播排隊"){
    const box=get("queue"),list=box.querySelector("ol");box.hidden=!names.length;box.querySelector("small").textContent=title;
    const page=Math.floor(Date.now()/5000)%Math.max(1,Math.ceil(names.length/5)),start=page*5;
    list.start=start+1;list.replaceChildren(...names.slice(start,start+5).map((name,i)=>{
      const li=document.createElement("li");const purpose=purposes[start+i];li.textContent=purpose && purpose!==title ? name+" · "+purpose : name;return li;
    }));
  }
  async function poll(){
    try{
      const url="/api/live-coins/activities/display"+(cursor==null?"":"?after="+cursor);
      const res=await fetch(url,{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(5000)});
      if(!res.ok)throw Error();
      const data=await res.json();failedAt=0;
      if(!data.live){if(!stage.hidden)clear();}
      else{
        stage.hidden=false;if(showQueue)queue(data.waiting,data.waitingPurposes,data.queueName);
        if(instance===data.instance)pending.push(...data.events.filter(e=>accepts(e.kind)));
        else if(accepts("winner") && data.winner && Date.now()-data.drawnAt<15000)pending.push({kind:"winner",name:data.winner,prize:data.prize});
        void play();
      }
      instance=data.instance;cursor=data.cursor;
    }catch{failedAt ||= Date.now();if(Date.now()-failedAt>10000 && !stage.hidden)clear();}
    setTimeout(poll,850);
  }
  if(demo){
    stage.hidden=false;
    const sample=params.getAll("option").slice(0,12);
    const options=sample.length>=2?sample:defaults;
    const purpose=params.get("purpose") || "觀眾組隊";
    if(showQueue)queue(["小浪花","阿珊","小潮"],[],purpose);
    if(showWheel)pending.push({kind:"wheel",name:"小浪花",result:options[options.length-1],options});
    if(view==="queue"){
      pending.push({kind:"queue",name:"小潮",queueName:purpose});
      setTimeout(()=>{
        queue(["阿珊","小潮"],[],purpose);
        pending.push({kind:"called",name:"小浪花",queueName:purpose});void play();
      },3000);
    }
    void play();
  }else void poll();
})();
