// Every evolution keeps its native species ID. The room and the client read the
// same cast geometry; only the client paints the cells below the VIEW marker.
function huntStrike(name,motif,duration,formation,lock=duration){
  return {name,kind:"shock",art:"hunt_"+motif,motif,duration,formation,lock};
}
function huntVolley(name,motif,pattern,count,speed,duration,lock=.62){
  return {name,kind:"spell",art:"hunt_"+motif,motif,pattern,count,speed,duration,lock};
}
const huntLords={
  brook:{id:2,name:"孢子母皇",hp:850,height:57,speed:46,ink:["#6c264c","#fa5682","#ffcf91"],skills:[
    huntStrike("菌傘綻放","cap",1.34,"bloom"),
    huntVolley("孢子雨","spore","drift",7,99,1.22),
    huntStrike("雙生毒蕈","cap",1.25,"twins",.88)]},
  caps:{id:3,name:"七彩凝膠王",hp:1000,height:54,speed:51,ink:["#214688","#18c9f0","#c2faff"],skills:[
    huntVolley("水珠分裂","bubble","skip",5,111,1.1),
    huntStrike("漣漪重壓","tide",1.22,"ripple"),
    huntVolley("交錯泡沫","bubble","wash",4,114,1.26)]},
  brookHidden:{id:0,name:"星砂小史",hp:1150,height:51,speed:59,ink:["#70428a","#fb96de","#fff49a"],skills:[
    huntStrike("星光噴泉","star",1.23,"fountain",.74),
    huntVolley("流星尾","star","comet",3,139,1.01),
    huntVolley("碎星環","star","orbit",10,99,1.31)]},
  meadow1:{id:19,name:"哥布戰團長",hp:1650,height:58,speed:62,ink:["#633033","#ff7545","#ffea75"],skills:[
    huntVolley("火矢齊射","bolt","arch",5,180,.99),
    huntStrike("裂地戰鼓","fang",1.3,"drum"),
    huntVolley("伏兵夾擊","bolt","ambush",6,154,1.24)]},
  meadow2:{id:25,name:"疾風狼王",hp:1850,height:50,speed:83,ink:["#184460","#19b8a5","#c6ffab"],skills:[
    huntStrike("疾風爪","claw",.97,"lead",.42),
    huntVolley("風牙連咬","blade","fang",4,184,1.07),
    huntStrike("雙狼合擊","claw",1.22,"pincer",.88)]},
  meadowHidden:{id:21,name:"熔岩巨岩",hp:2400,height:70,speed:42,ink:["#561e34","#ff432b","#ffc739"],skills:[
    huntStrike("熔核裂地","crag",1.4,"fissure"),
    huntVolley("隕石崩落","rock","meteor",7,145,1.25),
    huntStrike("震山踏","crag",1.38,"quake")]},
  reed:{id:10,name:"荊棘妖后",hp:3150,height:65,speed:54,ink:["#26483b","#6ebc35","#f8fa87"],skills:[
    huntStrike("樹根牢籠","thorn",1.22,"roots"),
    huntVolley("飛葉迴旋","leaf","return",12,141,1.09),
    huntVolley("藤蔓埋伏","leaf","sprout",6,160,1.19)]},
  bank:{id:12,name:"月蝕獵豹",hp:3600,height:52,speed:90,ink:["#211844","#8d5ce8","#f7c4ff"],skills:[
    huntVolley("殘月追影","blade","crescent",4,185,1.13),
    huntStrike("影爪亂舞","claw",1.14,"echo"),
    huntVolley("月牙散華","blade","lunar",7,171,1.01)]},
  sunnyHidden:{id:13,name:"雷冠賢者",hp:4150,height:64,speed:55,ink:["#3b2c86","#8d78ff","#cafffc"],skills:[
    huntStrike("雷鳴天罰","bolt",1.46,"storm"),
    huntVolley("球雷天幕","spark","curtain",8,163,1.16),
    huntStrike("雙極電場","bolt",1.37,"poles")]},
  city1:{id:27,name:"紫霧蛛后",hp:6100,height:47,speed:71,ink:["#3c104f","#b83cce","#fbadfc"],skills:[
    huntStrike("蛛絲囚籠","web",1.18,"web",.8),
    huntVolley("劇毒飛針","bolt","venom",7,186,1.12),
    huntVolley("蛛卵天降","spore","hatch",7,172,1.16)]},
  city2:{id:31,name:"黑曜翼衛",hp:7400,height:67,speed:65,ink:["#172442","#517bb9","#bbf8ff"],skills:[
    huntVolley("裂空翼刃","blade","wing",5,215,1.11),
    huntStrike("黑曜石牢","crag",1.32,"prison"),
    huntVolley("碎晶追魂","rock","seek",5,189,1.15)]},
  cityHidden:{id:32,name:"深淵大祭司",hp:8200,height:69,speed:56,ink:["#410e37","#ca255c","#ffb898"],skills:[
    huntStrike("血月祭壇","star",1.42,"altar"),
    huntVolley("噬魂輪","star","reaper",16,168,1.18),
    huntStrike("逆十字審判","bolt",1.37,"judgment",.89)]},
};
// Map keys also identify the original lord definitions. Each area shares three.
const areaLordPools=[
  ["brook","caps","brookHidden"], ["meadow1","meadow2","meadowHidden"],
  ["reed","bank","sunnyHidden"], ["city1","city2","cityHidden"]
];
function areaLords(map){return areaLordPools.find(group=>group.includes(map))}
// A separate stream keeps the result stable across clients, retries and host
// changes without consuming monster AI or loot randomness.
function lordForRound(map,seed,round){
  const pool=areaLords(map);
  let n=(seed^Math.imul(round,0x9e3779b9))>>>0;
  function roll(){
    n=(n+0x6d2b79f5)|0;
    let t=Math.imul(n^(n>>>15),1|n);
    t^=t+Math.imul(t^(t>>>7),61|t);
    return ((t^(t>>>14))>>>0)/4294967296;
  }
  return {key:pool[Math.floor(roll()*pool.length)],shiny:roll()<.03};
}
const huntPrism=huntVolley("極光迴廊","prism","prism",8,158,1.48);
const huntSpecies=new Map(Object.values(huntLords).map(v=>[v.id,v]));
function huntMonsterType(base,m){
  if(m.arenaHp)return {...base,hp:m.arenaHp};
  if(!m.maxHp)return base;
  const name=m.lord?(m.shiny?"異色・":"變異・")+huntSpecies.get(base.id).name:
    (m.golden?"黃金・":"菁英・")+base.name;
  return {...base,hp:m.maxHp,boss:!!m.lord || base.boss,name};
}
const huntClamp=(n,min,max)=>Math.max(min,Math.min(max,n));
// Lock once, sample a trail, or lead a runner. Only world coordinates are saved.
function aimHunt(m,c,actor,support,width){
  const age=c.duration-c.left;
  if(c.formation==="echo"){
    c.trail??=[];
    if(c.trail.length<3 && age>=c.trail.length*.29)c.trail.push([actor.x,support]);
  }
  if(c.left<=c.lock)return;
  c.y=support;
  if(c.formation==="lead"){
    if(!c.sample || age-c.sample[0]>=.15){
      const dx=c.sample?actor.x-c.sample[1]:0;
      c.lead=huntClamp(dx*1.65,-48,48);
      c.sample=[age,actor.x];
    }
    c.x=huntClamp(actor.x+c.lead,12,width-12);
  }else c.x=actor.x;
}
// One set of footprints for the wind-up, delayed detonations and damage.
// y is the lower edge, wait is measured from release, in seconds.
function huntFootprints(m,c,width){
  const cells=[],x=c.x,y=c.y,b=m.x,f=m.y;
  const add=(cx,bottom,r,height,wait=0)=>cells.push({x:cx,y:bottom,r,height,wait});
  const pair=(cx,offset,r,h,wait=0,bottom=y)=>{
    for(const side of [-1,1])add(cx+side*offset,bottom,r,h,wait);
  };
  const gap=(cx,r,span,h,wait=0,bottom=y)=>pair(cx,(span+r)/2,(span-r)/2,h,wait,bottom);
  const center=huntClamp(x,44,width-44);
  switch(c.formation){
    case "bloom":gap(b,48,120,44,0,f);break;
    case "twins":pair(center,56,29,78);add(center,y,21,32,.82);break;
    case "ripple":
      add(b,f,24,16);
      for(let i=1;i<=4;i++)pair(b,i*48,24,16,i*.19,f);
      break;
    case "fountain":
      add(x,y,18,106);pair(x,78,18,136,.38);pair(x,156,18,164,.76);break;
    case "drum":
      for(let i=0;i<6;i++)add(x+(i-2.5)*54*m.dir,y,27,20,.19*i);
      break;
    case "lead":add(x,y,39,45);break;
    case "pincer":
      pair(center,108,32,72);pair(center,51,25,58,.32);add(center,y,26,28,.79);break;
    case "fissure":
      for(let i=-2;i<=2;i++)add(x+i*94,groundY,23,i%2?75:130,i%2?.58:0);
      break;
    case "quake":add(x,groundY,310,26);break;
    case "roots":
      pair(center,84,17,119);pair(center,44,17,86,.33);add(center,y,26,40,.92);break;
    case "echo":c.trail.forEach(([u,v],i)=>add(u,v,24,50,.28*i));break;
    case "storm":
      for(let i=0;i<6;i++)add(x+(i-2)*72*m.dir,groundY,15,groundY,i*.18);
      break;
    case "poles":{
      const sign=center>width/2?-1:1;
      gap(center,36,200,groundY,0,groundY);
      gap(center+sign*75,36,200,groundY,.98,groundY);break;
    }
    case "web":
      pair(center,74,17,140);add(center,y-47,93,20);add(center,y,54,30,.87);break;
    case "prison":
      for(let i=-3;i<=3;i++)if(i!==-m.dir)add(huntClamp(x,83,width-83)+i*51,y,25.5,129,Math.abs(i)*.09);
      break;
    case "altar":
      gap(center,38,205,104);add(center,y,52,74,.96);break;
    case "judgment":
      add(x,groundY,21,groundY);add(x,y-46,240,18);
      pair(x,116,24,groundY,.78,groundY);add(x,y,239,20,.78);break;
  }
  return cells;
}
// Projectiles are specified by their initial world-space state. Explicit delay
// prevents a queued missile from damaging someone standing on its emitter.
function huntSalvo(m,c){
  const result=[],x=m.x,y=m.y-m.h*.52,u=c.x,v=c.y;
  const aim=Math.atan2(v-y,u-x),speed=c.speed;
  function send(sx,sy,vx,vy,params={}){
    result.push({x:sx,y:sy,vx,vy,life:3,trackLeft:0,...params});
  }
  const fire=(a,params={},scale=1)=>send(x,y,speed*scale*Math.cos(a),speed*scale*Math.sin(a),params);
  for(let i=0;i<c.count;i++){
    const j=i-(c.count-1)/2,k=Math.floor(i/2),side=i%2?1:-1;
    switch(c.pattern){
      case "drift":
        send(u+j*54,Math.max(-18,v-179),0,speed,{sway:52,rate:4,phase:i*1.3,wait:i%2*.28});break;
      case "skip":
        send(x,y,Math.sign(u-x||1)*(67+i*24),-95-i*24,{gravity:356,bounce:2});break;
      case "wash":
        send(u+side*166,v-43*k,-side*speed,0,{sway:58,rate:4,phase:i*Math.PI/2,vertical:true,wait:k*.46});break;
      case "comet":
        fire(aim+(i%2?-.44:.44),{trackLeft:.65,turn:1.9,wait:i*.28});break;
      case "orbit":
        fire(aim+i*2*Math.PI/c.count,{curl:.89,life:2.2});break;
      case "arch":
        send(x,y,Math.sign(u-x||1)*(152+10*j),(v-y)/.87-118-32*j,{gravity:270,wait:i*.13});break;
      case "ambush":
        send(u+side*194,v-(k%2?54:-8),-side*speed,0,{wait:k*.61+ (side>0?.16:0)});break;
      case "fang":
        fire(aim,{wait:i*.24,sway:99,rate:7,phase:i*Math.PI,vertical:true});break;
      case "meteor":
        send(u+j*58-58,Math.max(-30,v-210),53,58,{gravity:221,wait:(i*3%7)*.13});break;
      case "return":
        fire(aim+j*.31,{brake:1.06,life:2.05});break;
      case "sprout":
        send(u+side*(48+k*58),groundY-2,-side*(26+8*k),-303,{gravity:336,wait:(2-k)*.24});break;
      case "crescent":
        send(u+side*142,v-54-45*k,-side*speed,0,{trackLeft:.82,turn:2.34,wait:k*.39});break;
      case "lunar":
        fire(aim+j*.28,{curl:j*.43,wait:Math.abs(j)*.12});break;
      case "curtain":
        send(u+(j+(j>=0?1:0))*39,Math.max(-15,v-181),0,speed,{sway:78,rate:4,phase:0});break;
      case "venom":
        fire(aim+j*.22,{wait:.08*Math.abs(j),accel:1.7},.42);break;
      case "hatch":
        send(u+j*49,v-125,0,58,{wait:Math.abs(j)*.15,trackLeft:1.26,turn:1.8,accel:1.44});break;
      case "wing":
        send(x,y-18*Math.abs(j),Math.sign(u-x||1)*speed,(v-y+47*j)/Math.max(.65,Math.abs(x-u)/speed),{wait:Math.abs(j)*.18});break;
      case "seek":
        fire(aim+j*.64,{trackLeft:1.04,turn:2.65,wait:i*.18,accel:.94},.59);break;
      case "reaper":
        fire(aim+k*Math.PI/4+side*.18,{curl:side*1.55,wait:side>0?.47:0,life:2.2});break;
      case "prism":
        send(u+side*175,v-57*k,-side*speed,0,{sway:92,rate:5,phase:i*Math.PI,vertical:true,wait:k*.2});break;
    }
  }
  return result;
}
function moveHuntShot(s,dt){
  s.age=(s.age||0)+dt;
  if(s.gravity)s.vy+=s.gravity*dt;
  if(s.sway)s[s.vertical?"vy":"vx"]=s.sway*Math.sin(s.age*s.rate+s.phase);
  if(s.curl){
    const sn=Math.sin(s.curl*dt),cs=Math.cos(s.curl*dt);
    [s.vx,s.vy]=[s.vx*cs-s.vy*sn,s.vx*sn+s.vy*cs];
  }
  if(s.brake){
    s.ax??=-s.vx*s.brake;s.ay??=-s.vy*s.brake;
    s.vx+=s.ax*dt;s.vy+=s.ay*dt;
  }
  if(s.accel){
    const scale=1+s.accel*dt;
    if(Math.hypot(s.vx,s.vy)<235){s.vx*=scale;s.vy*=scale;}
  }
}
// VIEW
// Live palette swaps use the original walking and casting sheets. Neither
// particles nor the floating regalia expand the monster's collision mask.
const huntGoldInk=["#783719","#ffb42c","#fffa9a"];
const huntPrismInk=["#562a7f","#00edf5","#ffec8f"];
function huntInk(m){
  return m?.shiny?huntPrismInk:m?.golden?huntGoldInk:huntSpecies.get(m?.type?.id)?.ink||huntGoldInk;
}
function paintHuntRegalia(m,x){
  const [base,mid,light]=huntInk(m), y=Math.round(m.y),r=Math.round(m.bodyRadius+7);
  const clock=reducedFlash.matches?0:time;
  const age=m.lord?m.motionClock-m.appearAt+Math.min(.14,(performance.now()-m.sampled)/1000):2;
  const rise=clamp(age/.95,0,1);
  ctx.save();ctx.translate(x,y);
  if(m.lord && rise<1){
    ctx.globalAlpha=(1-rise)*(reducedFlash.matches?.35:.95);
    for(let i=-6;i<=6;i++){
      const px=i*r*.18, ht=m.h*(1.3+Math.cos(i*9)*.4);
      poly([[px-3,0],[px-2,-ht*.55],[px,-ht],[px+2,-ht*.32],[px+4,0]],i%2?mid:light);
    }
    for(let i=0;i<3;i++){
      const radius=(1+rise*1.4)*r-i*5;
      ellipseLine(0,-rise*12,radius,radius*.21,i===1?light:mid,i===1?1:2);
    }
  }
  ctx.globalAlpha=.78;
  ellipseLine(0,0,r,4,base,2.5);ellipseLine(0,0,r,4,mid,1);
  for(let i=0;i<(m.lord?12:6);i++){
    const t=(i*.413+clock*.54)%1;
    const u=Math.round(Math.cos(5.25*i+clock)*r);
    const v=Math.round(-t*m.h);
    ctx.globalAlpha=Math.sin(Math.PI*t);
    if(i%3===0)glint(u,v,3,light);else rect(u,v,2,3,mid);
  }
  if(m.lord){
    ctx.globalAlpha=1;
    ctx.translate(0,Math.round(-m.h-7+Math.sin(clock*3)*1.6-(1-rise)*13));
    for(const side of [-1,1]){
      for(let i=0;i<3;i++){
        const u=side*(13+3*i);
        linePath([[u,1-i*2],[u+side*5,-2-i*2]],base,3);
        linePath([[u,1-i*2],[u+side*5,-2-i*2]],light,1);
      }
    }
    poly([[-11,-6],[-5,-2],[0,-10],[5,-2],[11,-6],[8,4],[-8,4]],"#351d3c");
    poly([[-9,-3],[-5,0],[0,-8],[5,0],[9,-3],[7,2],[-7,2]],"#f8ae36");
    rect(-7,1,14,1,"#fff4ae");
    poly([[-3,-2],[0,-6],[3,-2],[0,2]],mid);glint(0,-3,2,light);
  }
  ctx.restore();
  const filter=m.golden?"sepia(1) saturate(4.6) brightness(1.27)":m.shiny?
    "hue-rotate(152deg) saturate(1.5) brightness(1.28)":m.lord?
    "hue-rotate(-24deg) saturate(1.55) contrast(1.08)":"hue-rotate(42deg) saturate(1.5)";
  ctx.filter=filter;
  if(m.lord)ctx.globalAlpha=.24+rise*.76;
}
// Paint each projectile around its true centre; the trailing stream is decorative.
function huntSigil(motif,[dark,body,light]){
  switch(motif){
    case "bolt":
      poly([[-12,-3],[2,-3],[2,-5],[8,0],[2,5],[2,3],[-12,3]],dark);
      poly([[-10,-1],[3,-2],[6,0],[3,2],[-10,1]],body);
      linePath([[-8,0],[4,0]],light,1);break;
    case "rock":
      poly([[-7,-2],[-2,-7],[5,-5],[7,2],[2,7],[-5,5]],dark);
      poly([[-5,-1],[-2,-5],[4,-4],[5,1],[0,5],[-3,3]],body);
      linePath([[-3,-2],[0,-4],[3,-3]],light,2);break;
    case "blade":case "leaf":
      poly([[-6,-10],[2,-6],[6,0],[3,6],[-5,10],[-1,0]],dark);
      poly([[-3,-7],[2,-4],[5,0],[2,5],[-3,7],[1,0]],body);
      linePath([[0,-5],[4,0],[0,5]],light,1.4);
      if(motif==="leaf")linePath([[-8,1],[0,-2],[5,0]],light,1);break;
    case "bubble":case "spore":
      ellipseLine(0,0,5,5,dark,3);
      ellipseLine(0,0,5,5,body,2);
      if(motif==="spore")rect(-3,-3,6,6,body);
      rect(-3,-4,3,2,light);rect(3,1,1,2,light);break;
    default:
      glint(0,0,9,dark);glint(0,0,7,body);glint(0,0,4,light);
      if(motif==="prism" || motif==="spark")ellipseLine(0,0,5,5,light,1);
  }
}
// Four columns, three rows. Frames follow huntLords declaration order.
const lordOrbits=sceneSurface("assets/vfx/lord-orbits-v1.png");
const orbitIndex=new Map(Object.values(huntLords).map(({id},i)=>[id,i]));
function huntCore(m,motif,ink,r,angle=0){
  const i=orbitIndex.get(m?.type.id);
  ctx.save();
  const spin=[2,5,6,11].includes(i);
  if(spin)ctx.rotate(reducedFlash.matches?0:time*(i===11?5:2.3));
  else if(i!==0 && i!==1 && i!==8)ctx.rotate(angle);
  if(i!=null && lordOrbits.naturalWidth){
    ctx.drawImage(lordOrbits,(i%4)*144+3,Math.floor(i/4)*144+3,138,138,-r,-r,r*2,r*2);
  }else{
    ctx.scale(r/8,r/8);huntSigil(motif,ink);
  }
  if(motif==="prism")ellipseLine(0,0,r+1,r+1,huntPrismInk[1],1);
  ctx.restore();
}
function paintHuntMark(cell,ink,remaining,locked){
  const {r,height:h}=cell,x=Math.round(cell.x-cam),y=Math.round(cell.y);
  const [dark,body,light]=ink;
  const strength=clamp(1-remaining/1.48,.09,1);
  ctx.save();ctx.translate(x,y);
  ctx.globalAlpha=(locked?.39:.21)+strength*.55;
  const g=ctx.createLinearGradient(0,0,0,-h);
  g.addColorStop(0,body+"a8");g.addColorStop(.18,body+"61");g.addColorStop(1,body+"2d");
  ctx.fillStyle=g;ctx.fillRect(-r,-h,2*r,h);
  for(const side of [-1,1]){
    const edge=side*r;
    linePath([[edge,0],[edge,-h]],dark,2.5);
    linePath([[edge,0],[edge,-h]],locked?light:body,1);
    for(let a=5;a<h;a+=22){
      const v=-((a+strength*22)%h);
      linePath([[edge-side*4,v+3],[edge,v],[edge+side*3,v+3]],light,1.4);
    }
  }
  linePath([[-r,0],[r,0]],dark,5);
  linePath([[-r*strength,0],[r*strength,0]],locked?light:body,2.6);
  if(h<100)linePath([[-r,-h],[r,-h]],body,1);
  const sy=-Math.min(66,h+4);
  poly([[-6,sy-6],[0,sy+2],[6,sy-6],[0,sy-3]],dark);
  linePath([[-4,sy-5],[0,sy-1],[4,sy-5]],light,2);
  ctx.restore();
}
function paintHuntCast(m,c,progress){
  const x=Math.round(m.x-cam),y=Math.round(m.y-m.h*.54);
  const ink=huntInk(m),[dark,body,light]=ink;
  const locked=c.left<=(c.lock??castLockTime);
  ctx.save();
  if(c.formation){
    for(const cell of huntFootprints(m,c,room.width)){
      if(cell.wait>.64 && c.formation!=="echo")continue;
      paintHuntMark(cell,ink,c.left+cell.wait,locked);
    }
  }else if(c.kind==="shock"){
    for(const ox of shockCenters(c))floorWarning(ox-cam,c.y,c.radius,progress,locked,false,c.height);
  }else if(locked){
    // Show incoming emitters, leaving the actual flight path unobstructed.
    for(const s of huntSalvo(m,c)){
      if(Math.hypot(s.x-m.x,s.y-y)<48)continue;
      const u=s.x-cam,v=Math.max(8,s.y);
      ellipseLine(u,v,7,7,dark,2.5);ellipseLine(u,v,7,7,body,1.3);
      glint(u,v,3+progress*2,light);
    }
  }
  const r=m.bodyRadius+10-progress*6;
  const n=c.formation?3:4;
  for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n+(reducedFlash.matches?0:progress*2.1);
    const u=x+Math.cos(a)*r,v=y+Math.sin(a)*r;
    ctx.save();ctx.translate(Math.round(u),Math.round(v));
    huntCore(m,c.motif,ink,5+progress*3,a);ctx.restore();
  }
  glint(x,y,progress*9,light);
  caption(c.name,x,Math.max(10,m.y-m.h-24),light,9);
  ctx.restore();
}
function paintHuntShot(s){
  const ink=huntInk(s.owner),[dark,body,light]=ink;
  const index=orbitIndex.get(s.owner.type.id),a=Math.atan2(s.vy,s.vx);
  ctx.save();ctx.translate(Math.round(s.x-cam),Math.round(s.y));
  if(s.wait>0){
    ctx.globalAlpha=.65;
    ellipseLine(0,0,6,6,dark,2);glint(0,0,5,light);
    ctx.restore();return;
  }
  ctx.save();ctx.rotate(a);
  const length=Math.min(30,Math.hypot(s.vx,s.vy)*.14);
  if(index===0 || index===1 || index===6){
    for(let j=1;j<=3;j++){
      const v=Math.sin(s.life*10+j*3)*4;
      ellipseLine(-j*5,v,3-j*.6,3-j*.6,body,1.7);
      rect(-j*5-1,v-1,2,2,light);
    }
  }else if(index===8 || index===9){
    for(const side of [-1,1]){
      const path=[[-length,side*3],[-length*.78,0],[-length*.6,side*5],[-4,0]];
      linePath(path,body,3);linePath(path,light,1);
    }
  }else if(index===4 || index===7 || index===11){
    for(const side of [-1,1])poly([[2,0],[-6,side*7],[-length,side*9],[-8,side*4]],body);
  }else{
    poly([[-length-4,0],[-6,-5],[1,0],[-6,5]],dark);
    poly([[-length,0],[-3,-3],[0,0],[-3,3]],body);
    linePath([[-length*.8,0],[0,0]],light,1.6);
    if(index===5 || index===3)for(let i=1;i<=3;i++)rect(-length+i*3,Math.sin(s.life*21+i*2)*6,2,2,light);
  }
  ctx.restore();
  if(s.trackLeft>0)ellipseLine(0,0,11,11,light,1);
  huntCore(s.owner,s.huntArt,ink,index===3||index===9||index===10?11:9,a);
  ctx.restore();
}
function paintHuntBurst(w){
  const caster=mobs.find(m=>m.lord),ink=huntInk(caster);
  if(w.wait>0){
    if(w.wait<=.68)paintHuntMark(w,ink,w.wait,true);
    return;
  }
  const [dark,body,light]=ink;
  const t=clamp(1-w.life/w.duration,0,1);
  const lift=Math.max(.07,1-t*t);
  ctx.save();ctx.translate(Math.round(w.x-cam),Math.round(w.y));
  ctx.globalAlpha=lift*(reducedFlash.matches?.6:1);
  if(w.impact){
    const id=caster?.type.id;
    if(id===3 || id===2){
      for(let i=0;i<5;i++){
        const a=i*1.257;
        ellipseLine(Math.cos(a)*t*21,Math.sin(a)*t*17,3*lift,3*lift,body,2);
      }
    }else if(id===13 || id===27){
      for(let i=0;i<5;i++){
        const a=i*1.257;
        linePath([[0,0],[Math.cos(a+.6)*8,Math.sin(a+.6)*8],[Math.cos(a)*t*25,Math.sin(a)*t*25]],light,1.5);
      }
    }else{
      for(let i=0;i<4;i++){
        ctx.save();ctx.rotate(Math.PI*.5*i+t);ctx.translate(17*t,0);
        huntCore(caster,w.huntArt,ink,5*lift);ctx.restore();
      }
    }
    huntCore(caster,w.huntArt,ink,9*lift);
    ellipseLine(0,0,3+t*11,3+t*11,body,2);
    for(let i=0;i<7;i++){
      const a=i*2*Math.PI/7;
      glint(Math.cos(a)*(5+15*t),Math.sin(a)*(5+15*t),3,light);
    }
    ctx.restore();return;
  }
  const r=w.r,h=w.height*lift;
  ellipseLine(0,-1,r,4,dark,4);ellipseLine(0,-1,r,4,light,1.4);
  if(r>60 || w.height>=200){
    ctx.fillStyle=body+"59";ctx.fillRect(-r,-h,r*2,h);
    if(w.huntArt!=="bolt"){
      for(let i=-r+6;i<r;i+=12){
        const length=h*(.47+Math.abs(Math.sin(i*24))*.53);
        poly([[i-7,0],[i,-length],[i+6,0]],dark);
        poly([[i-4,0],[i,-length+3],[i+3,0]],body);
        linePath([[i,-2],[i,-length*.66]],light,1.5);
      }
    }
  }
  if(w.huntArt==="bolt"){
    const horizontal=r>h && w.height<40;
    const lanes=horizontal?1:Math.ceil(r/22);
    const seed=reducedFlash.matches?0:Math.floor(t*9);
    for(let i=0;i<lanes;i++){
      const u=-r+(2*i+1)*r/lanes;
      const path=[],count=horizontal?30:16;
      for(let j=0;j<=count;j++){
        const d=Math.sin(37*i+j*14+seed)*.75;
        path.push(horizontal?[(2*j/count-1)*r,h*(d-1)/2]:[u+d*r/lanes,-h*j/count]);
      }
      linePath(path,dark,7);linePath(path,body,4.6);linePath(path,light,2);
      if(!horizontal){
        for(const j of [4,9]){
          const [px,py]=path[j];
          linePath([[px,py],[px+7,py+h*.09],[px+2,py+h*.12],[px+11,py+h*.19]],light,1);
        }
      }
    }
  }else if(w.huntArt==="web"){
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4;
      linePath([[0,-h/2],[Math.cos(a)*r,(Math.sin(a)-1)*h/2]],body,2);
    }
    for(const k of [.3,.6,.95])ellipseLine(0,-h/2,r*k,h*k/2,light,1);
  }else{
    const count=w.huntArt==="claw"?3:5;
    for(let j=0;j<count;j++){
      const u=(j/(count-1)-.5)*1.48*r;
      const high=h*(1-.4*Math.abs(u/r)), span=r/count;
      if(w.huntArt==="cap" || w.huntArt==="tide"){
        const v=high*.67;
        rect(u-2,-v,4,v,light);
        poly([[u-span,-v],[u-span*.65,-high+2],[u,-high],[u+span*.8,-high+2],[u+span,-v]],dark);
        linePath([[u-span*.7,-v],[u,-high+2],[u+span*.6,-v]],body,3);
        rect(u-2,-high+2,2,2,light);
      }else if(w.huntArt==="star"){
        linePath([[u,0],[u,-high]],body,3);glint(u,-high,10,dark);glint(u,-high,7,light);
      }else{
        const lean=w.huntArt==="claw"?r*.48:w.huntArt==="thorn"?-u*.5:u*.25;
        const tip=u+lean*.5,root=u-lean*.5;
        poly([[root-span,0],[u-span*.8,-high*.6],[tip,-high],[u+span*.5,-high*.43],[root+span,0]],dark);
        poly([[root-span*.64,0],[tip,-high+3],[root+span*.44,0]],body);
        linePath([[root,-2],[tip,-high+3]],light,1);
      }
    }
  }
  if(caster){
    ctx.save();ctx.translate(0,-Math.min(56,h*.78));huntCore(caster,w.huntArt,ink,11*lift,-Math.PI/2);ctx.restore();
  }
  for(let i=0;i<9;i++){
    const a=i*7.33;
    glint(Math.cos(a)*r*(.6+.4*t),-(.25+Math.sin(a)*.23+t*.55)*Math.min(h,74),2,light);
  }
  ctx.restore();
}
