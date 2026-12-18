"use strict";
function createFishBillboard(parent) {
  const layer=document.createElement("section"), message=document.createElement("strong"), sender=document.createElement("small");
  layer.className="fish-billboard";layer.hidden=true;layer.setAttribute("role","status");
  const ink=document.createElement("span");message.append(ink);
  layer.append(message,sender);parent.append(layer);
  function fit(){
    if(layer.hidden || !message.clientHeight)return;
    let lo=1,hi=Math.min(message.clientHeight,300);
    while(lo<hi){
      const size=Math.ceil((lo+hi)/2);
      message.style.fontSize=size+"px";
      if(message.scrollHeight<=message.clientHeight && message.scrollWidth<=message.clientWidth)lo=size;else hi=size-1;
    }
    message.style.fontSize=lo+"px";
  }
  new ResizeObserver(fit).observe(parent);
  return {
    show(text,name,colors=[]){
      const palette=Array.isArray(colors) && colors.length<=2 && colors.every(c=>/^#[0-9a-f]{6}$/i.test(c)) ? colors : [];
      ink.style.color=palette[0] || "";
      ink.classList.toggle("gradient-ink",palette.length===2);
      ink.style.backgroundImage=palette.length===2 ? "linear-gradient(100deg,"+palette.join(",")+")" : "";
      ink.textContent=text;sender.textContent=name;message.dir="auto";sender.dir="auto";
      layer.hidden=false;fit();
    },
    hide(){layer.hidden=true;}
  };
}

(()=>{
  const tank=document.getElementById("water"),params=new URLSearchParams(location.search);
  if(!tank || params.get("layer")==="alert")return;
  const display=createFishBillboard(tank);
  if(params.get("preview")==="1"){
    if(params.get("effect")!=="billboard")return;
    const text="音無，今天也辛苦了！";
    const duration=Math.max(3,Math.min(12,Number(params.get("seconds")) || 6))*1000;
    function preview(){display.show(text,"星砂",params.getAll("color"));setTimeout(display.hide,duration);}
    setTimeout(preview,400);setInterval(preview,duration+2200);return;
  }
  let slots=[],serverTime=0,received=0,active=null,timer;
  function paint(){
    clearTimeout(timer);
    const now=serverTime+performance.now()-received;
    const next=slots.find(s=>s.endsAt>now);
    if(!next || next.startsAt>now){
      display.hide();active=null;
      if(next)timer=setTimeout(paint,Math.ceil(next.startsAt-now));
    }else{
      if(active!==next.id){active=next.id;display.show(next.message,next.name,next.colors);}
      timer=setTimeout(paint,Math.ceil(next.endsAt-now));
    }
  }
  async function poll(){
    try {
      const response=await fetch("/api/live-coins/activities/billboard",{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(5000)});
      if(!response.ok)throw Error();
      const data=await response.json();slots=data.slots;serverTime=data.now;received=performance.now();paint();
    }catch{ /* Paid slots already received have their own expiry timer. */ }
    setTimeout(poll,1250);
  }
  void poll();
})();
