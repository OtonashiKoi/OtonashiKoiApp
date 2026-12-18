const fish=document.getElementById("fish"), match=document.getElementById("match"), team=document.getElementById("team");
fish.src="/static/striped-fish/index.html"+location.search;
const cards=Array.from({length:4},()=>{
  const card=document.getElementById("member").content.firstElementChild.cloneNode(true);
  team.append(card);return card;
});
let frame=null, lastFrame=0, players=[], previousMonster, clearTimer, reconnectDelay=1000;
function meter(el,value,max,prefix="") {
  const known=Number.isFinite(value)&&Number.isFinite(max);
  const text=prefix+(known?value+" / "+max:"—");
  if(el.lastElementChild.textContent!==text)el.lastElementChild.textContent=text;
  el.firstElementChild.style.width=(known&&max?clamp(100*value/max,0,100):0)+"%";
}
function showMember(card,player){
  card.classList.toggle("empty",!player);
  if(!player){card.removeAttribute("data-key");return;}
  card.dataset.key=player.key;
  const face=actorPortrait(player.template || "male");
  const portrait=card.querySelector("img");
  if(portrait.getAttribute("src")!==face)portrait.src=face;
  const name=card.querySelector("strong");if(name.textContent!==player.name){name.textContent=player.name;name.classList.toggle("long-name",Array.from(player.name).length>8);}
  const v=player.vitals;
  meter(card.querySelector(".hp"),player.down?0:v?.hp,v?.maxHp,"HP ");
  meter(card.querySelector(".mp"),v?.mp,v?.maxMp,"MP ");
  const bar=card.querySelector(".skills"),skills=v?.skills||[];
  while(bar.children.length>skills.length)bar.lastElementChild.remove();
  skills.forEach(([key,seconds],i)=>{
    let slot=bar.children[i];
    if(!slot){slot=document.createElement("span");slot.append(new Image(),document.createElement("b"));bar.append(slot);}
    if(slot.dataset.key!==key){
      slot.dataset.key=key;slot.firstChild.alt=key;slot.firstChild.src=/^(dwarflord_|spirit_revive_)/.test(key) && skillArt[key]
        ? techniqueFrame(key,6).toDataURL() : "assets/skill-icons/"+key+".webp";
    }
    const label=seconds?String(seconds):"";
    if(slot.lastChild.textContent!==label)slot.lastChild.textContent=label;
  });
}
function toFish(){
  frame=null;match.hidden=true;fish.style.visibility="";players=[];
  for(const card of cards)showMember(card,null);
}
function blend(a,b,t){return a+(b-a)*t;}
function receive(next){
  clearTimeout(clearTimer);
  if(!next)return toFish();
  const now=performance.now(),same=next.run===frame?.run;
  if(!same){
    players=[];for(const card of cards)showMember(card,null);
    room=next.arena;roomId=room.id;regions[roomId]=room;arenaBosses.add(room.bossId);
    for(const gate of room.portals)regions[gate.to]={name:gate.name};
    view.width=room.width;canvas.width=room.width*2;canvas.height=view.height*2;
    document.getElementById("bossName").textContent=room.name;
  }
  const old=new Map(players.map(p=>[p.key,p]));
  players=next.players.map(p=>{
    const prior=old.get(p.key),cue=p.skillCue;
    return {...p,fromX:prior?.x??p.x,fromY:prior?.y??p.y,
      cast:cue && cue.id!==prior?.cast?.id ? {...cue,start:now} : prior?.cast};
  });
  previousMonster=same?frame.monster:null;
  const byKey=new Map(players.map(p=>[p.key,p]));
  for(const card of cards)if(!byKey.has(card.dataset.key))showMember(card,null);
  for(const player of players){
    const card=cards.find(c=>c.dataset.key===player.key)||cards.find(c=>!c.dataset.key);
    if(card)showMember(card,player);
  }
  meter(document.querySelector(".boss"),next.monster?.hp??0,room.maxHp);
  frame=next;lastFrame=now;match.hidden=false;fish.style.visibility="hidden";
  clearTimer=setTimeout(toFish,next.won||next.wiped?2400:3200);
}
// The read-only viewer has no job tree. Trail the interpolated player pose,
// never the intended destination in the network cue.
const broadcastMoves=new Set(["swordsman_dash","warrior_charge","dwarf_roll","rogue_shadow_step",
  "mage_blink","healer_wing","archer_retreat","tactician_feint","bard_waltz","barrier_mage_gate","gambler_shuffle"]);
const heroBodyHeight=51*heroScale;
function paint(now){
  requestAnimationFrame(paint);
  if(!frame || !imagesByKey[room.theme]?.naturalWidth)return;
  const mix=clamp((now-lastFrame)/90,0,1);
  time=frame.time+Math.min(.12,(now-lastFrame)/1000);
  const boss=frame.monster;
  mobs=boss?[{...boss,type:{id:room.bossId,name:room.name,hp:room.maxHp},
    x:blend(previousMonster?.x??boss.x,boss.x,mix),y:blend(previousMonster?.y??boss.y,boss.y,mix)}]:[];
  ctx.setTransform(2,0,0,2,0,0);ctx.imageSmoothingEnabled=false;
  drawField(view.width);
  for(const player of players){
    const cast=player.cast;
    if(player.down || !cast || !broadcastMoves.has(cast.key)) continue;
    const elapsed=(now-cast.start)/1000;
    if(elapsed>=.48) continue;
    const x=blend(player.fromX,player.x,mix), y=blend(player.fromY,player.y,mix);
    cast.wake ??= {key:cast.key,dir:Math.sign(cast.tx-cast.x)||player.dir,seconds:.29,
      path:[[cast.x,cast.y-heroBodyHeight*.5]]};
    if(elapsed<.29) sampleTravelWake(cast.wake,x,y);
    paintTravelWake(cast.wake,x,elapsed);
  }
  for(const player of players){
    const x=blend(player.fromX,player.x,mix),y=blend(player.fromY,player.y,mix);
    if(player.down){rect(x-2,y-22,4,22,"#eee6cf");rect(x-8,y-17,16,4,"#eee6cf");continue;}
    ctx.save();ctx.translate(x,y);ctx.scale(player.dir,1);ctx.translate(player.dx,0);
    drawPeerPose(player, y);ctx.restore();
    if(player.cast && !broadcastMoves.has(player.cast.key)) {
      const cast=player.cast,t=(now-cast.start)/480;
      if(t>=0 && t<1)drawSpellCel(cast.key,Math.floor(t*4),blend(cast.x,cast.tx,Math.min(1,t*2)),blend(cast.y,cast.ty,Math.min(1,t*2)),42,38,{dir:player.dir});
    }
    caption(player.name,x,y+9,"#fff4d5",7);
  }
  hostileShots=mobs.length?frame.shots.map(s=>({...s,owner:mobs[0]})):[];
  groundFlashes=frame.waves;drawHostiles();
}
function connect(){
  const url=new URL("/api/little-otonashi/rescue/boss-broadcast",location.href);
  url.protocol=location.protocol==="https:"?"wss:":"ws:";
  const socket=new WebSocket(url);
  socket.onmessage=e=>{reconnectDelay=1000;receive(JSON.parse(e.data));};
  socket.onclose=()=>{clearTimeout(clearTimer);toFish();setTimeout(connect,reconnectDelay);reconnectDelay=Math.min(15000,reconnectDelay*2);};
}
toFish();connect();requestAnimationFrame(paint);
