"use strict";
const {townNpcs:buildings, regions:streets, groundY}=village;
const names={town:"主街",foundry:"工坊街",garden:"花園"};
const ids=Object.keys(buildings), streetIds=Object.keys(streets);
const storageKey="little-otonashi-village-layout-v2";
const $=id=>document.getElementById(id);
const canvas=$("scene"), palette=$("palette"), status=$("status");
const art={}, base="../assets/world/";
const defaults=Object.fromEntries(ids.map(id=>[id,{street:buildings[id].street,x:buildings[id].door}]));
let plan=structuredClone(defaults), street="town", selected=null, drag=null, loaded=false;
function parsePlan(text){
  const value=JSON.parse(text);
  if(![1,2].includes(value?.version) || !ids.every(id=>Object.hasOwn(value.buildings??{},id)))throw Error();
  const next={};
  for(const id of ids){
    const point=value.buildings[id];
    if(value.version===1 && ["garden","foundry"].includes(point?.street)){next[id]=defaults[id];continue;}
    if(point===null){next[id]=null;continue;}
    if(!point || !streetIds.includes(point.street) || !Number.isInteger(point.x) ||
       point.x<0 || point.x>streets[point.street].width)throw Error();
    next[id]={street:point.street,x:point.x};
  }
  return next;
}
function serialize(){return JSON.stringify({version:2,buildings:plan});}
let fromLink=false;
try{
  const query=new URLSearchParams(location.hash.slice(1)).get("plan");
  const raw=query || localStorage.getItem(storageKey);
  if(raw){plan=parsePlan(raw);fromLink=!!query;}
}catch{status.textContent="無法讀取配置，已顯示原始村落。";}
if(fromLink)status.textContent="已開啟分享的配置";
function commit(){
  let saved=false;
  try{localStorage.setItem(storageKey,serialize());saved=true;}catch{}
  if(fromLink){history.replaceState(null,"",location.pathname+location.search);fromLink=false;}
  status.textContent=saved?"已儲存草稿":"可複製配置連結保留草稿";
  refresh();
}
function xForPlacement(id,map,x){
  const edge=Math.ceil(art["house-"+id].width*buildings[id].scale/2);
  x=Math.max(edge,Math.min(streets[map].width-edge,Math.round(x)));
  for(const [lo,hi] of streets[map].stairs)if(x>lo && x<hi)x=x<(lo+hi)/2?lo:hi;
  return x;
}
function floor(map,x){
  for(const [left,y,width] of streets[map].ledges)if(x>=left&&x<=left+width)return y;
  return groundY;
}
const sky=50,height=groundY+sky+46;
function bounds(id){
  const {street:map,x}=plan[id],img=art["house-"+id],size=buildings[id].scale;
  const w=Math.round(img.width*size),h=Math.round(img.height*size);
  return {x:x-w/2,y:sky+floor(map,x)-h+3,w,h};
}
function draw(target,map,highlight){
  const ctx=target.getContext("2d"),room=streets[map],width=room.width;
  ctx.save();ctx.scale(target.width/width,target.height/height);ctx.imageSmoothingEnabled=false;
  const bg=map==="town"?art.background:art["district-"+map];
  const cropHeight=Math.min(bg.height,bg.width*height/width);
  ctx.drawImage(bg,0,(bg.height-cropHeight)*.62,bg.width,cropHeight,0,0,width,height);
  ctx.fillStyle="#b39a72";ctx.fillRect(0,groundY+sky,width,46);
  ctx.fillStyle="#d7bf91";ctx.fillRect(0,groundY+sky,width,3);
  const deck=art["prop-"+map],ratio={town:.04,foundry:.17,garden:.46}[map];
  for(const [x,y,w] of room.ledges){
    const h=(groundY-y)/(.97-ratio);
    ctx.drawImage(deck,x-5,sky+y-ratio*h,w+10,h);
  }
  const wood=map==="garden",stairImg=art["prop-"+(wood?"wood":"stone")+"-stairs"];
  const [lower,upper,top,bottom]=({town:[.18,.82,.23,.96],foundry:[.29,.78,.3,.92],garden:[.26,.76,.34,.88]})[map];
  for(const [l,r,y1,y2] of room.stairs){
    const w=(r-l)/(upper-lower),h=Math.abs(y2-y1)/(bottom-top);
    ctx.save();ctx.translate(y2>y1?r+l:0,sky);if(y2>y1)ctx.scale(-1,1);
    ctx.drawImage(stairImg,l-lower*w,Math.min(y1,y2)-top*h,w,h);ctx.restore();
  }
  if(map==="town")ctx.drawImage(art["prop-fountain"],650,sky+groundY-74,76,74);
  const routes={caps:"新手村外的草叢",meadow1:"起始的草原",town:"主街",foundry:"工坊街",garden:"花園"};
  ctx.font="bold 13px system-ui";ctx.textAlign="center";
  for(const [to,pos] of room.gates){
    const ledge=pos<room.ledges.length?room.ledges[pos]:null;
    const x=ledge?ledge[0]+ledge[2]/2:pos;
    const y=sky+(ledge?ledge[1]:groundY)+16;
    const label="↑ "+routes[to],w=ctx.measureText(label).width+10;
    ctx.fillStyle="#344639";ctx.fillRect(x-w/2,y-12,w,17);ctx.fillStyle="#fff4c9";ctx.fillText(label,x,y);
  }
  for(const id of ids.filter(id=>plan[id]?.street===map)){
    const box=bounds(id),x=plan[id].x;
    ctx.drawImage(art["house-"+id],box.x,box.y,box.w,box.h);
    const [dx,above,w]=buildings[id].sign,sign=art["sign-"+id],h=w*sign.height/sign.width;
    ctx.drawImage(sign,x+dx-w/2,sky+floor(map,x)-above-h/2,w,h);
    if(highlight===id){ctx.strokeStyle="#fff2ae";ctx.lineWidth=3;ctx.setLineDash([7,4]);ctx.strokeRect(box.x-2,box.y-2,box.w+4,box.h+4);ctx.setLineDash([]);}
  }
  ctx.restore();
}
function refresh(){
  canvas.width=streets[street].width;canvas.height=height;
  if(loaded)draw(canvas,street,selected);
  for(const b of $("streets").children)b.setAttribute("aria-pressed",b.dataset.street===street);
  for(const b of palette.children){
    const id=b.dataset.id;
    b.setAttribute("aria-pressed",selected===id);
    b.lastChild.textContent=plan[id]?names[plan[id].street]:"未配置";
  }
  $("selection").textContent=selected?buildings[selected].venue+"　"+(plan[selected]?names[plan[selected].street]+" · X "+plan[selected].x:"未配置"):"選一棟建築，再點街景放置；街上的建築可以直接拖曳。";
  $("put").disabled=!loaded || !selected;
  $("remove").disabled=!selected || !plan[selected];
}
function place(id,x){
  plan[id]={street,x:xForPlacement(id,street,x)};
}
for(const key of streetIds){
  const b=document.createElement("button");b.dataset.street=key;b.textContent=names[key];
  b.onclick=()=>{street=key;refresh();};$("streets").append(b);
}
for(const id of ids){
  const b=document.createElement("button"),im=document.createElement("img"),name=document.createElement("strong");
  b.dataset.id=id;im.src=base+"village-house-"+id+".webp";im.alt="";name.textContent=buildings[id].venue;
  im.draggable=false;b.append(im,name,document.createElement("small"));palette.append(b);b.draggable=true;
  b.onclick=()=>{selected=id;refresh();};
  b.ondragstart=e=>{selected=id;e.dataTransfer.setData("text/plain",id);refresh();};
}
function cursor(e){
  const r=canvas.getBoundingClientRect();
  return {x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*height/r.height};
}
canvas.ondragover=e=>e.preventDefault();
canvas.ondrop=e=>{e.preventDefault();const id=e.dataTransfer.getData("text/plain");if(loaded&&ids.includes(id)){selected=id;place(id,cursor(e).x);commit();}};
canvas.onpointerdown=e=>{
  if(!loaded || e.button!==0)return;
  const {x,y}=cursor(e);
  const hit=[...ids].reverse().find(id=>{
    if(plan[id]?.street!==street)return false;
    const b=bounds(id);return x>=b.x && x<=b.x+b.w && y>=b.y && y<=b.y+b.h;
  });
  if(!hit&&!selected)return;
  selected=hit||selected;
  drag={id:e.pointerId,offset:hit?plan[hit].x-x:0,previous:plan[selected]?{...plan[selected]}:null};
  canvas.setPointerCapture(e.pointerId);
  if(!hit)place(selected,x);
  refresh();
};
canvas.onpointermove=e=>{if(drag?.id===e.pointerId){place(selected,cursor(e).x+drag.offset);refresh();}};
canvas.onpointerup=e=>{if(drag?.id===e.pointerId){drag=null;commit();}};
canvas.onpointercancel=e=>{if(drag?.id===e.pointerId){plan[selected]=drag.previous;drag=null;refresh();}};
canvas.onkeydown=e=>{
  if(!selected || !loaded || !["ArrowLeft","ArrowRight"].includes(e.key))return;
  e.preventDefault();const x=plan[selected]?.street===street?plan[selected].x:streets[street].width/2;
  const direction=e.key==="ArrowLeft"?-1:1;
  let n=x+direction*(e.shiftKey?20:4);
  const stair=streets[street].stairs.find(([lo,hi])=>n>lo&&n<hi);
  if(stair)n=direction<0?stair[0]:stair[1];
  place(selected,n);commit();
};
$("put").onclick=()=>{place(selected,streets[street].width/2);commit();canvas.focus();};
$("remove").onclick=()=>{plan[selected]=null;commit();};
$("share").onclick=async()=>{
  const link=new URL(location.href);link.hash=new URLSearchParams({plan:serialize()}).toString();
  try{await navigator.clipboard.writeText(link.href);status.textContent="已複製配置連結";}catch{prompt("複製配置連結",link.href);}
};
$("png").disabled=true;
$("png").onclick=()=>{
  const sheet=document.createElement("canvas");sheet.width=1400;sheet.height=400*streetIds.length;
  const ctx=sheet.getContext("2d");ctx.fillStyle="#f2ecda";ctx.fillRect(0,0,sheet.width,sheet.height);
  streetIds.forEach((map,index)=>{
    const y=index*400,strip=document.createElement("canvas");strip.width=streets[map].width;strip.height=height;
    draw(strip,map,null);ctx.fillStyle="#354738";ctx.font="bold 22px system-ui";ctx.fillText("新手村 ・ "+names[map],28,y+30);
    ctx.drawImage(strip,(sheet.width-strip.width)/2,y+39);
  });
  sheet.toBlob(blob=>{if(!blob)return;const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="新手村建築配置.png";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);});
};
async function load(key,url){
  const im=new Image();im.src=url;await im.decode();art[key]=im;
}
refresh();
Promise.all([
  load("background",base+"story/town.webp"),
  ...["foundry","garden"].map(key=>load("district-"+key,base+"story/"+key+".webp")),
  ...ids.flatMap(id=>["house-"+id,"sign-"+id]).concat(streetIds.map(id=>"prop-"+id),"prop-stone-stairs","prop-wood-stairs","prop-fountain")
    .map(key=>load(key,base+"village-"+key+".webp"))
]).then(()=>{loaded=true;$("png").disabled=false;refresh();}).catch(()=>{status.textContent="建築圖載入失敗，請重新整理。";});
