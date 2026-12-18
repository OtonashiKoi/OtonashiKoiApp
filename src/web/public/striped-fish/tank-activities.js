"use strict";
function startTankActivities(params,onPoll,obscured){
  const panel=document.getElementById("tank-event"),rack=panel.querySelector(".prize-wheel"),wheel=rack.querySelector("div");
  const caption=panel.querySelector(".event-caption"),title=caption.querySelector("small"),name=caption.querySelector("bdi"),result=caption.querySelector("strong");
  const kinds={wheel:"直播轉盤",raffle:"加入抽獎",winner:"抽獎得主",queue:"加入隊伍",called:"輪到你了"};
  const colors=["#397775","#aa586c","#5c5187","#87603c","#386b89","#705680"];
  let instance,cursor,token=0,running=false,queue=[],failed=0;
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function visibleFor(ms,version){
    while(ms>0 && version===token){
      panel.hidden=obscured();
      const dt=Math.min(100,ms);await sleep(dt);
      if(!panel.hidden)ms-=dt;
    }
    return version===token;
  }
  function draw(options){
    const slice=360/options.length;
    wheel.style.background="conic-gradient(from "+(-slice/2)+"deg,"+options.map((_,i)=>colors[i%colors.length]+" "+(i*slice)+"deg "+((i+1)*slice)+"deg").join(",")+")";
    wheel.replaceChildren(...options.map((option,i)=>{
      const label=document.createElement("span");label.style.transform="rotate("+(i*slice)+"deg)";
      const chars=Array.from(option),limit=options.length>6?3:6;
      label.textContent=chars.length>limit?chars.slice(0,limit).join("")+"…":option;return label;
    }));
  }
  async function play(){
    if(running)return;
    running=true;const version=token;
    while(version===token && queue.length){
      while(obscured() && version===token)await sleep(100);
      if(version!==token)return;
      const e=queue.shift();
      rack.hidden=e.kind!=="wheel";panel.dataset.wheel=String(!rack.hidden);
      name.textContent=e.name || "觀眾";title.textContent=kinds[e.kind];result.textContent="";
      panel.hidden=false;
      if(e.kind==="wheel"){
        const options=e.options?.length?e.options:[e.result];
        draw(options);
        const animation=wheel.animate([{transform:"rotate(0deg)"},{transform:"rotate("+(1440-360/options.length*Math.max(0,options.indexOf(e.result)))+"deg)"}],
          {duration:matchMedia("(prefers-reduced-motion: reduce)").matches?50:1900,easing:"cubic-bezier(.12,.68,.22,1)",fill:"forwards"});
        while(animation.playState!=="finished" && version===token){
          if(obscured()){animation.pause();panel.hidden=true;}
          else{if(animation.playState==="paused")animation.play();panel.hidden=false;}
          await sleep(80);
        }
        if(version!==token){animation.cancel();return;}
        result.textContent=e.result;
        if(!await visibleFor(3000,version)){animation.cancel();return;}
        animation.cancel();
      }else{
        result.textContent=e.queueName || e.prize || "";
        if(!await visibleFor(3300,version))return;
      }
      panel.hidden=true;
    }
    if(version===token)running=false;
  }
  function reset(){token++;queue=[];running=false;panel.hidden=true;onPoll(null);}
  async function load(){
    try{
      const r=await fetch("/api/live-coins/activities/display?tank=1"+(cursor==null?"":"&after="+cursor),{
        cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(5000)});
      if(!r.ok)throw Error();
      const d=await r.json();failed=0;
      if(!d.live){if(running || !panel.hidden)reset();else onPoll(null);}
      else{
        onPoll(d.poll);
        if(instance===d.instance)queue.push(...d.events.filter(e=>Object.hasOwn(kinds,e.kind)));
        else if(d.winner && Date.now()-d.drawnAt<12000)queue.push({kind:"winner",name:d.winner,prize:d.prize});
        void play();
      }
      instance=d.instance;cursor=d.cursor;
    }catch{failed ||= Date.now();if(Date.now()-failed>10000)reset();}
    setTimeout(load,1100);
  }
  if(params.get("preview")!=="1"){void load();return;}
  const demo=params.get("activity");
  const configured=params.getAll("option").filter(Boolean).slice(0,12);
  if(demo==="poll"){
    const p={id:"demo",question:params.get("question") || "下一站想去哪裡？",options:configured.length>=2?configured:["陽光草原","古城","月照雪山"],votes:[]};
    p.votes=p.options.map(()=>0);onPoll(p);
    [2,0,1,1,2,1].forEach((lane,i)=>setTimeout(()=>{const choice=lane%p.options.length;p.votes[choice]++;onPoll({...p});},1800+1200*i));
  }else if(Object.hasOwn(kinds,demo)){
    const e={kind:demo,name:"小浪花",options:["泡泡雨","珊瑚花火","星光潮汐"],result:"珊瑚花火",prize:"直播小禮物",queueName:"觀眾組隊"};
    if(configured.length>=2){e.options=configured;e.result=configured.at(-1);}
    if(params.get("prize"))e.prize=params.get("prize");
    if(params.get("purpose"))e.queueName=params.get("purpose");
    function demoEvent(){queue.push(e);void play();}
    demoEvent();setInterval(demoEvent,7000);
  }
}
