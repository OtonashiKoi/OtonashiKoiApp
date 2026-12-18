"use strict";
(()=>{
  const params=new URLSearchParams(location.search),obs=params.get("obs")==="1";
  const ticket=document.getElementById("ticket"),name=document.getElementById("winner"),detail=document.getElementById("detail");
  let last="",lastSuccess=0;
  const clock=new Intl.DateTimeFormat("zh-TW",{timeZone:"Asia/Taipei",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"});
  function render(winner,note,drawnAt,prize){
    const key=JSON.stringify([winner,note,drawnAt,prize]);if(key===last)return;last=key;
    ticket.hidden=obs && !winner && params.get("preview")!=="1";
    name.textContent=winner || "等待開獎";detail.textContent=[prize,note].filter(Boolean).join(" · ");
    ticket.dataset.won=String(!!winner);ticket.classList.remove("reveal");
    if(winner){void ticket.offsetWidth;ticket.classList.add("reveal");}
  }
  async function poll(){
    try{
      const r=await fetch("/api/live-coins/activities/display",{credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(6000)});
      if(!r.ok)throw Error();
      const data=await r.json();lastSuccess=Date.now();
      render(data.winner,data.winner?(data.drawnAt?"開獎時間　"+clock.format(data.drawnAt):"已開獎"):
        (data.raffleCount?"本輪已有 "+data.raffleCount+" 人報名":"本輪尚無報名"),data.drawnAt,data.prize);
    }catch{if(Date.now()-lastSuccess>10000)render(null,"暫時無法更新，重新連線中…");}
    setTimeout(poll,1600);
  }
  if(params.get("preview")==="1"){
    const prize=params.get("prize");
    render(null,"示範抽獎 · 3 人報名",null,prize);
    setTimeout(()=>render("小浪花","示範中獎者",1,prize),1100);
  }else{
    render(null,"讀取本輪結果中…");void poll();
  }
})();
