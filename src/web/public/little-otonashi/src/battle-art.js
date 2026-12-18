// Palettes and silhouettes are shared by a technique's field animation and its HUD icon.
const enemyTechniques = {
  shock:"monster_shock", arrow:"monster_arrow", spell:"monster_spell", fan:"monster_fan",
  slimeShock:"royal_surge", slimeSpell:"royal_comet",
};
function enemyTechniqueKey(kind, id) {
  if (id === royalSlimeId) return kind === "shock" ? enemyTechniques.slimeShock : enemyTechniques.slimeSpell;
  if (id === 9) return {shock:"mirasa_fault", fan:"mirasa_fan", arrow:"mirasa_snipe"}[kind] || enemyTechniques[kind];
  return enemyTechniques[kind];
}
const skillArt = {
  swordsman_dash:["breach","jade"],
  swordsman_crescent:["sabre","ice"],
  warrior_charge:["flame","ember"],
  warrior_cleave:["fault","ember"],
  dwarf_roll:["wall","iron"],
  dwarf_anvil:["mountain","iron"],
  rogue_shadow_step:["fang","night"],
  rogue_veil:["smoke","night"],
  mage_blink:["nova","ice"],
  mage_focus:["vortex","night"],
  healer_wing:["wings","sun"],
  healer_judgment:["lance","sun"],
  archer_retreat:["tide","jade"],
  archer_blast_arrow:["comet","ember"],
  tactician_feint:["chart","jade"],
  tactician_command:["anthem","ember"],
  bard_waltz:["anthem","night"],
  bard_crescendo:["rest","sun"],
  barrier_mage_gate:["gates","ice"],
  barrier_mage_ward:["halo","night"],
  gambler_shuffle:["reroll","ember"],
  gambler_ricochet:["loaded","sun"],
  mirasa_fault:["fault","ember"], mirasa_fan:["fang","ember"], mirasa_snipe:["lance","sun"],
  spirit_revive_player:["wings","sun"], spirit_revive_self:["light","sun"],
  monster_shock:["quake","iron"], monster_arrow:["lance","ember"], monster_spell:["vortex","ice"],
  monster_fan:["fang","ember"], royal_surge:["tide","ice"], royal_comet:["comet","ice"],
  archer_aim: ["sight","jade"], archer_pierce_arrow: ["lance","jade"],
  bard_battle_anthem: ["anthem","sun"], bard_silence_song: ["rest","night"],
  barrier_mage_barrier: ["gates","ice"], barrier_mage_reflect: ["bind","night"],
  warrior_berserk: ["flame","ember"], warrior_death_will: ["wings","ember"],
  gambler_turn_the_table: ["reroll","ice"], gambler_loaded_dice: ["loaded","night"],
  dwarf_iron_wall: ["wall","iron"], dwarf_quake_strike: ["quake","sun"],
  dwarflord_quake_strike: ["fault","ember"], dwarflord_mountain_breaker: ["mountain","iron"],
  dwarflord_aftershock: ["echo","sun"], mage_mana_burst: ["nova","ember"],
  mage_mana_drain: ["vortex","night"], healer_holy_light: ["light","jade"],
  healer_divine_shield: ["halo","sun"], swordsman_shield_bash: ["shield","iron"],
  swordsman_armor_rend: ["split","ember"], holyblade_pierce: ["sabre","ice"],
  holyblade_bulwark: ["rampart","sun"], rogue_backstab: ["fang","night"],
  rogue_smoke_bomb: ["smoke","night"], tactician_analysis: ["chart","ice"],
  tactician_formation_break: ["breach","jade"],
};
const skillInks = {
  jade:["#173d37","#289b7c","#87f5c2","#f3ffe7"], night:["#33213f","#8450a6","#df9aff","#fff2fc"],
  sun:["#553727","#ca8238","#ffda73","#fff8cc"], ice:["#1a345f","#387fc5","#85e9ff","#f3ffff"],
  ember:["#552738","#cb454b","#ffa355","#fff4bf"], iron:["#26374d","#55748a","#bbdceb","#fffff0"],
};
const techniqueFrames = new Map();
function techniqueFrame(key, frame) {
  const cacheKey = key + "/" + frame;
  if (techniqueFrames.has(cacheKey)) return techniqueFrames.get(cacheKey);
  const [shape, palette] = skillArt[key];
  const [dark,mid,bright,white] = skillInks[palette];
  const image = document.createElement("canvas");
  image.width = 88; image.height = 72;
  const g = image.getContext("2d"); g.translate(44,38);
  const t=frame/15, spread=Math.sin(t*Math.PI), pulse=Math.sin(Math.min(1,t*3)*Math.PI/2);
  function line(points, ink=bright, width=2) {
    // Integer-grid strokes keep the same edge at gameplay and icon sizes.
    for(let j=1;j<points.length;j++) {
      const [x,y]=points[j-1], [u,v]=points[j];
      const steps=Math.max(1,Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y))));
      g.fillStyle=ink;
      for(let i=0;i<=steps;i++) g.fillRect(Math.round(x+(u-x)*i/steps), Math.round(y+(v-y)*i/steps),width,width);
    }
  }
  function plate(pts,color=mid) {
    g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(Math.round(x),Math.round(y)):g.moveTo(Math.round(x),Math.round(y)));g.closePath();g.fillStyle=color;g.fill();
    line([...pts,pts[0]], dark,2);
  }
  function star(x,y,r) {
    line([[x-r,y],[x+r,y]],bright);line([[x,y-r],[x,y+r]],bright);
    g.fillStyle=white;g.fillRect(Math.round(x)-1,Math.round(y)-1,3,3);
  }
  function ring(x,y,rx,ry,n=12,ink=bright,spin=0) {
    const pts=Array.from({length:n+1},(_,i)=>[x+rx*Math.cos(i*2*Math.PI/n+spin),y+ry*Math.sin(i*2*Math.PI/n+spin)]);
    line(pts,ink);
  }
  function blade(x,y,len,dy) {
    plate([[x,y],[x+len*.3,y-3],[x+len,y+dy],[x+len*.4,y+4]],mid);
    line([[x+2,y],[x+len-1,y+dy]],white);
  }
  function shield(x,y,r) {
    plate([[x-r,y-r*.7],[x,y-r],[x+r,y-r*.7],[x+r*.8,y+r*.4],[x,y+r],[x-r*.8,y+r*.4]]);
    line([[x-r+2,y-r*.6],[x,y-r+2],[x+r-2,y-r*.6]],white);
    line([[x,y-r+4],[x,y+r-3]],bright);
  }
  const r=9+pulse*8, lift=3-8*t;
  switch(shape) {
    case "sight": case "chart":
      ring(0,0,r,r,shape==="chart"?6:16,mid,t*.4);
      for(const sign of [-1,1]) {line([[sign*(r+5),0],[sign*(r-4),0]],white);line([[0,sign*(r+5)],[0,sign*(r-4)]],white);}
      if(shape==="chart") line([[-11,6],[-4,-5],[6,4],[12,-9]],bright);
      else star(0,0,3); break;
    case "lance": case "sabre": case "fang": case "split": case "breach": {
      if(shape==="split") {shield(-7-spread*4,3,9);shield(6+spread*4,-4,8);}
      if(shape==="breach") for(let j=-1;j<=1;j++) ring(j*12,4+j*5,7,8,4,mid);
      const count=shape==="fang"?3:shape==="sabre"?2:1;
      for(let j=0;j<count;j++) blade(-27+t*10,10+j*4,40+pulse*9,-15-j*4);
      if(shape==="lance") line([[-26,-1],[-15,-2],[-7,-5]],bright);
      break;
    }
    case "anthem": case "rest":
      for(let j=0;j<3;j++) {const x=-16+j*14,y=lift+Math.sin(t*4+j)*5;
        if(shape==="anthem") {ring(x,y+4,4,2,8,bright);line([[x+4,y+4],[x+4,y-9],[x+9,y-7]],white);}
        else {line([[x-2,y-8],[x+4,y-5],[x-2,y+1],[x+3,y+5],[x,y+9]],bright);}}
      ring(0,13,16+spread*9,4,16,mid);break;
    case "gates": case "bind":
      ring(0,6,r+6,7,8,bright,t*.2);
      for(let j=0;j<(shape==="gates"?8:4);j++) {const a=j*Math.PI/(shape==="gates"?4:2)+t*.6,x=Math.cos(a)*r,y=Math.sin(a)*6;
        if(shape==="gates")line([[x-2,y+5],[x-2,y-9],[x+2,y-9],[x+2,y+5]],mid);
        else line([[x*1.45,y-14],[x,y+3],[-x*.6,y+9]],white);}
      break;
    case "flame": case "nova":
      for(let j=-2;j<=2;j++) {const x=j*6,y=14-Math.abs(j)*2,tip=8+spread*11+(2-Math.abs(j))*5;
        plate([[x-5,y],[x-4,y-9],[x+3,y-tip],[x+3,y-6],[x+6,y]],mid);
        line([[x,y-2],[x+2,y-tip*.55]],bright);}
      if(shape==="nova") {ring(0,4,10+t*18,4+t*5,12,bright);star(1,-2,6);}break;
    case "wings": case "halo": case "shield": case "wall": case "rampart":
      if(shape==="halo")ring(0,-13,r,5,16,white);
      if(shape==="wings")for(const sign of [-1,1])for(let j=0;j<3;j++)blade(sign*5,2+j*3,sign*(22-j*4),-14+j*2);
      if(shape==="wall"||shape==="rampart")for(const sign of [-1,1])shield(sign*(13+spread*3),4,shape==="wall"?9:13);
      shield(0,lift,shape==="rampart"?17:14);
      if(shape==="shield"||shape==="halo") star(0,lift-2,4);break;
    case "loaded": case "reroll":
      for(let j=0;j<2;j++){const x=(j?1:-1)*(8+3*spread),y=lift+(j?3:-3);
        plate([[x-5,y-5],[x+3,y-7],[x+7,y-3],[x+6,y+5],[x-3,y+7],[x-6,y+3]],mid);
        for(const [dx,dy] of j&&shape==="loaded"?[[-2,-2],[2,2],[2,-2],[-2,2]]:[[0,0]]) {g.fillStyle=white;g.fillRect(Math.round(x+dx),Math.round(y+dy),2,2);}}
      if(shape==="reroll")ring(0,6,19+spread*4,6,12,bright,t);break;
    case "quake": case "fault": case "mountain": case "echo":
      for(let j=-2;j<=2;j++){const x=j*8,y=14-Math.abs(j)*2;
        const h=(shape==="echo"?5:shape==="mountain"?26:15)*(1-Math.abs(j)*.18)*(.55+spread);
        plate([[x-5,y],[x+2,y-h],[x+6,y]],mid);line([[x-4,y-1],[x+2,y-h+2]],bright);}
      ring(0,14,14+t*18,4+t*4,12,bright);
      if(shape==="fault"||shape==="echo")ring(0,15,6+t*16,2+t*3,12,white);break;
    case "vortex": case "smoke":
      for(let j=0;j<5;j++){const a=j*1.26+t*3,x=Math.cos(a)*(shape==="smoke"?13:17*(1-t)),y=lift+Math.sin(a)*9;
        if(shape==="smoke") {plate([[x-8,y],[x-4,y-7],[x+4,y-6],[x+8,y],[x+3,y+5],[x-5,y+4]],j%2?dark:mid);}
        else line([[x*1.6,y*1.4],[x,y],[x*.5,y*.5]],bright);}
      if(shape==="vortex")star(0,0,4);break;
    case "tide": case "comet":
      if(shape==="comet") for(let j=0;j<3;j++)blade(-25,7+j*3,22,-11);
      else {ring(0,10,18+spread*8,5,16,bright);ring(0,12,10+spread*8,3,16,mid);}
      plate([[-13,-7],[-7,-2],[0,-12],[7,-2],[13,-7],[10,7],[-10,7]],mid);
      line([[-11,-5],[-7,0],[0,-9],[7,0],[11,-5]],white);
      star(0,3,3);break;
    case "light":
      for(let j=-1;j<=1;j++){const x=j*11,y=lift+Math.abs(j)*6;
        line([[x-4,y],[x+4,y]],bright,3);line([[x,y-6],[x,y+6]],white,2);}
      ring(0,15,10+12*spread,4,12,mid);break;
  }
  for(let j=0;j<6;j++){const a=j*1.047+.4,rad=15+t*18;star(Math.cos(a)*rad,Math.sin(a)*rad*.65,frame<9&&j%2===0?2:1);}
  techniqueFrames.set(cacheKey,image);return image;
}
const techniqueIcons = new Map();
function paintTechniqueIcon(canvas,key) {
  if (jobActionsByKey.has(key) || /^(holyblade_|dwarflord_|spirit_revive_)/.test(key)) {
    canvas.width=canvas.height=56;
    if(!techniqueIcons.has(key)){
      const image=new Image();
      image.src=skillIcon(null,{key});
      techniqueIcons.set(key,image.decode().then(()=>image).catch(()=>null));
    }
    techniqueIcons.get(key).then(image=>{
      if(image)canvas.getContext("2d").drawImage(image,0,0,56,56);
      else canvas.getContext("2d").drawImage(techniqueFrame(key,6),9,6,70,57,0,0,56,56);
    });
    return;
  }
  canvas.width=42;canvas.height=34;
  const pen=canvas.getContext("2d");pen.imageSmoothingEnabled=false;
  pen.drawImage(techniqueFrame(key,6),9,6,70,57,0,0,42,34);
}

function drawRoyalCore(x,m) {
  const y=m.y-(m.h*.88+1)/2, r=m.hurt>.18?6:4;
  ctx.save();
  ctx.translate(Math.round(x),Math.round(y));
  poly([[-r,0],[0,-r-2],[r,0],[0,r+2]],"#243a65");
  poly([[-r+1,0],[0,-r],[r-1,0],[0,r]],"#87f1ff");
  rect(-1,-2,2,3,"#fff7c4");
  for(const side of [-1,1]) {
    const edge=side*m.bodyRadius;
    linePath([[edge-side*3,-3],[edge,0],[edge-side*3,3]],"#233955",2.5);
    linePath([[edge-side*3,-3],[edge,0],[edge-side*3,3]],"#ffe69b",1);
  }
  ctx.restore();
}
const enemyInks = {
  shock:["#642c39","#ed8c55","#fff19d"], slime:["#193559","#43bfe8","#fff2a6"],
  arrow:["#472c42","#ec9869","#fff0be"], spell:["#412556","#ac6adc","#ffe4ff"],
  fan:["#462946","#de6e91","#ffdf9c"],
};
function floorWarning(x,y,r,progress,locked,royal,h=shockHeight) {
  const [dark,body,edge]=royal?enemyInks.slime:enemyInks.shock;
  ctx.fillStyle=royal?"#256acb64":"#bd483b55";
  ctx.fillRect(x-r,y-h,2*r,h);
  for(let dx=-r+6;dx<r-3;dx+=10) {
    const height=3+3*Math.sin((dx/r+1)*Math.PI/2);
    linePath([[x+dx-2,y-2],[x+dx+2,y-2-height]],body,1.5);
  }
  for(const side of [-1,1]){
    const end=x+side*r, arrow=end-side*5;
    linePath([[arrow,y+1],[end,y+1],[end,y-h],[arrow,y-h]],dark,4);
    linePath([[arrow,y+1],[end,y+1],[end,y-h],[arrow,y-h]],edge,1.5);
    linePath([[x+side*2,y-3],[x+side*r*progress,y-3]],edge,2);
  }
  ellipseLine(x,y-2,r,4,dark,2.5);ellipseLine(x,y-2,r,4,body,1);
  const cy=y-h-7, mark=locked?5:8;
  if(royal) {
    poly([[x-8,cy-5],[x-4,cy-2],[x,cy-8],[x+4,cy-2],[x+8,cy-5],[x+6,cy+1],[x-6,cy+1]],dark);
    linePath([[x-7,cy-4],[x-4,cy-1],[x,cy-6],[x+4,cy-1],[x+7,cy-4]],edge,2);
  }
  for(const side of [-1,1])
    linePath([[x+side*(mark+3),cy+3],[x+side*mark,cy+6],[x+side*3,cy+6]],locked?edge:body,2);
  glint(x,y-4,locked?5:3,edge);
}
function drawRangedCharge(m,c,progress) {
  const [,body,edge]=enemyInks[m.type.id===royalSlimeId?"slime":c.kind];
  const mx=m.x-cam,my=m.y-m.h*.52;
  const angle=Math.atan2(c.y-my,c.x-cam-mx);
  if(c.kind==="arrow"){
    ctx.save();ctx.translate(mx,my);ctx.rotate(angle);drawArrow(progress*5,0,body);ctx.restore();
  }else{
    const r=5+progress*6;
    ellipseLine(mx,my,r,r*.68,body,2);
    for(let i=0;i<4;i++){const a=i*Math.PI/2+progress*2;glint(mx+Math.cos(a)*r,my+Math.sin(a)*r*.68,2,edge);}
    glint(mx,my,3+4*progress,edge);
  }
}
function drawEnemyMissile(s) {
  if (drawBossMissile(s)) return;
  const royal=s.owner.type.id===royalSlimeId;
  const [dark,body,edge]=enemyInks[royal?"slime":s.kind];
  ctx.save();ctx.translate(Math.round(s.x-cam),Math.round(s.y));ctx.rotate(Math.atan2(s.vy,s.vx));
  if(s.kind==="arrow"){
    linePath([[-18,2],[-8,2],[0,0]],body,1);drawArrow(0,0,body);
  }else if(s.kind==="fan"){
    poly([[-13,1],[-5,-2],[0,-4],[5,0],[-2,4],[-7,2]],dark);
    poly([[-8,0],[0,-3],[4,0],[-2,2]],body);linePath([[-4,0],[3,-1]],edge,2);
  }else{
    const age=2.5-s.life;
    for(let j=3;j>=1;j--){const x=-4*j,y=Math.sin(age*17-j)*2;
      rect(x-2,y-2,j===1?5:3,3,j===3?dark:body);}
    poly([[-6,-1],[-3,-5],[2,-5],[5,-1],[4,3],[0,5],[-4,3]],dark);
    poly([[-4,-1],[-1,-3],[2,-2],[3,1],[0,3],[-3,2]],body);
    glint(0,0,3,edge);
    if(royal){linePath([[-4,-5],[-5,-9],[-2,-7],[0,-10],[2,-7],[5,-9],[4,-5]],edge,1);}
  }
  ctx.restore();
}
function drawGroundBurst(w) {
  if(w.art && drawRiteBurst(w))return;
  const t=clamp(1-w.life/.3,0,1),x=w.x-cam,y=w.y, [dark,body,edge]=w.royal?enemyInks.slime:enemyInks.shock;
  ctx.save();ctx.globalAlpha=1-t*t;
  ellipseLine(x,y-2,w.r,4,dark,4);ellipseLine(x,y-2,w.r,4,edge,1.5);
  const motif=bossWaveArt(w);
  const frame=reducedFlash.matches?1:t<.26?1:t<.7?2:3;
  if (motif && drawSpellCel(motif,frame,x,y+1,2*w.r,Math.min(72,w.r+30),
      {pivotY:.91,alpha:reducedFlash.matches?.68:1})) {ctx.restore();return;}
  for(let j=-3;j<=3;j++){
    const sx=x+j*w.r/3.65;
    const rise=(1-Math.abs(j)*.14)*(8+14*Math.sin(t*Math.PI));
    if(w.royal){
      poly([[sx-6,y],[sx-5,y-rise*.6],[sx+1,y-rise],[sx+5,y-rise*.55],[sx+7,y]],dark);
      poly([[sx-3,y-1],[sx-3,y-rise*.5],[sx+1,y-rise+3],[sx+4,y-1]],body);
      rect(sx-2,y-rise*.6,2,4,edge);
    }else{
      linePath([[sx-7,y],[sx-2,y-4],[sx+1,y-2],[sx+6,y-8]],body,2);
      poly([[sx-4,y],[sx+2,y-rise],[sx+6,y]],dark);linePath([[sx-3,y-1],[sx+2,y-rise+1]],edge,1);
    }
  }
  ctx.restore();
}

function drawBuffAura(x,y,ink) {
  const phase=reducedFlash.matches?0:time*1.7;
  ctx.save();
  ellipseLine(x,y-1,13,3,"#283d54",2);ellipseLine(x,y-1,13,3,ink,1);
  for(let j=0;j<3;j++){
    const a=phase+j*Math.PI*2/3;
    glint(x+Math.cos(a)*12,y-5-Math.sin(a)*3,2,ink);
  }
  ctx.restore();
}

// The socket, cast recipient and footprint stay in world space while the camera moves.
function drawTechniqueWake(fx, t, height) {
  const [shape,palette]=skillArt[fx.key],[shade,ink,light]=skillInks[palette];
  const x=fx.actor.x-cam,y=fx.actor.y-height*.55;
  ctx.save();
  ctx.globalAlpha=.8*(1-t);
  if(fx.origin) {
    const ox=fx.origin[0]-cam,oy=fx.origin[1],dx=x-ox,dy=y-oy;
    // Draw a brief connection after the instantaneous debuff lands.
    const bend=Math.min(13,Math.hypot(dx,dy)*.16);
    for(const side of [-1,1]) {
      const pts=[];
      for(let j=0;j<=12;j++){
        const u=j/12;if(u<t*.8)continue;
        pts.push([Math.round(ox+dx*u), Math.round(oy+dy*u+side*bend*Math.sin(u*Math.PI*2)*(1-t))]);
      }
      if(pts.length>1)linePath(pts,side===1?ink:light,side===1?2:1);
    }
    glint(ox,oy,5*(1-t),light);
  }
  const r=9+Math.sin(Math.min(t*1.8,1)*Math.PI/2)*16;
  const floorY=fx.actor.y-1;
  if(["quake","fault","mountain","echo","gates","bind","nova","rampart","halo"].includes(shape)) {
    ellipseLine(x,floorY,r,4,shade,3);ellipseLine(x,floorY,r,4,light,1);
    for(let j=0;j<6;j++){
      const a=j*Math.PI/3+.2;
      const px=x+Math.cos(a)*r,py=floorY+Math.sin(a)*4;
      linePath([[px-2,py],[px,py-3],[px+2,py]],ink,1);
    }
  }else if(["sabre","split","fang","lance","breach"].includes(shape)){
    const length=12+20*(1-t);
    for(const side of [-1,1]){
      const px=x+fx.dir*(t*20-8);
      linePath([[px-fx.dir*length,y+side*3+10],[px,y+side*3],[px+fx.dir*8,y-4]],side===1?ink:light,1.4);
    }
  }else{
    for(let j=0;j<3;j++){
      const a=j*2.095+t*2.6,px=x+Math.cos(a)*(r*.72),py=y+Math.sin(a)*7-12*t;
      glint(px,py,2+2*(1-t),light);
    }
  }
  ctx.restore();
}

// These are battlefield strokes. Each starts at the equipped weapon socket.
const techniqueTrails = [], techniqueImpacts = [];
// The outer edge is present on the hit frame and remains at the collision
// ellipse. Only the inner wave expands, so it cannot imply a second hit.
function drawTechniqueBurst(f,t) {
  const [shape,palette]=skillArt[f.sk.key], [dark,mid,bright,white]=skillInks[palette];
  const {radius:r,vertical:v}=f, soft=reducedFlash.matches;
  ctx.save();
  ctx.translate(Math.round(f.x-cam),Math.round(f.y));
  ctx.scale(f.dir,1);
  ctx.globalAlpha=(soft?.42:.75)*(1-t*t);
  ellipseLine(0,0,r,v,dark,2.7);
  ellipseLine(0,0,r,v,bright,1.25);
  if(!soft) {
    const wave=1-(1-t)**4;
    ellipseLine(0,0,r*wave,v*wave,mid,3*(1-t));
    ellipseLine(0,0,r*wave,v*wave,white,1);
    const inward=shape==="vortex" || shape==="bind";
    const density=shape==="chart" || shape==="loaded"?6:10;
    for(let i=0;i<density;i++){
      const a=Math.PI*2*i/density+(inward?-1:1)*t*.9,dx=Math.cos(a)*r,dy=Math.sin(a)*v;
      const scale=inward?1-.8*wave:.45+.55*wave;
      const x=dx*scale,y=dy*scale;
      if(shape==="rest" || shape==="gates" || shape==="chart") {
        const lift=(i%3+1)*3*Math.sin(Math.PI*t);
        linePath([[x,y],[x,y-lift]],bright,2);
        if(shape==="rest") rect(x-2,y-1,3,2,white);
        else glint(x,y-lift,2,white);
      } else {
        const offset=(inward?1:-1)*.12*(1-t);
        linePath([[x+dx*offset,y+dy*offset],[x,y]],bright,2);
        glint(x,y,2-t,white);
      }
    }
  }
  ctx.restore();
}
function chantMeter(){
  const action=castingSpell();
  if(action)return {key:action.sk.key,ratio:clamp((action.chant.duration-p.at)/action.chant.cast,0,1)};
  if(weaponCast?.family==="staff_2h"){
    const elapsed=time-weaponCast.start;
    return {key:"beam",ratio:clamp(weaponCast.hits?1-(elapsed-.4)/2:elapsed/.4,0,1)};
  }
  if(weaponCast?.family==="bow" && !weaponCast.released){
    const elapsed=time-weaponCast.start;
    return {key:"bow",ratio:clamp(elapsed/1.25,0,1)};
  }
}
function chantPacket(){
  const meter=chantMeter();
  if(meter)return {key:meter.key,tick:Math.round(meter.ratio*20)};
}
function drawChantMeter(cx,barY,key,ratio,own){
  const bow=key==="bow", beam=key==="beam";
  if(!bow && !beam && !Object.hasOwn(chantPlans,key))return;
  const perfect=bow && ratio>=.44 && ratio<=.656;
  const tint=bow?(perfect?"#ffed7c":"#ade79a"):beam?"#94dcff":chantPlans[key].tint;
  const width=own?50:34,x=Math.round(clamp(cx,width/2+2,view.width-width/2-2)-width/2);
  const y=Math.round(Math.max(14-sceneOffsetY(),barY-10));
  ctx.save();
  rect(x-2,y-2,width+4,8,"#1c1b30");
  rect(x-1,y-1,width+2,6,own?"#d6ae75":"#7a8bac");
  rect(x,y,width,4,"#2b2542");
  const n=Math.round(width*ratio);
  if(n){rect(x,y,n,4,tint);rect(x,y,n,1,"#fff8d6");}
  if(bow){
    for(const at of [.44,.656])rect(x+Math.round(width*at),y-1,1,6,"#ffcf54");
  }
  if(own){
    caption(bow?(perfect?"完美":"瞄準"):beam?"魔力洪流":jobActionsByKey.get(key).name,
      x+width/2,y-3,tint,7);
    glint(x+n,y+2,3.4,"#fffbdc");
  }
  ctx.restore();
}

// Snapshot the ground point used by the party distance check. The ring is a
// single pulse, never a moving zone that suggests late entrants get the buff.
const supportWaves=[];
function startSupportWave(key,x,y){
  const party=partyPulses[key];
  const colors={healer_divine_shield:"#93ffcf",barrier_mage_ward:"#77dfff",
    bard_battle_anthem:"#ffafdf",tactician_command:"#ffc672",mage_focus:"#cda3ff"};
  supportWaves.push({key,x,y,start:time,color:colors[key]||"#ffdb84",radius:party?partyPulseRadius:16});
}
function drawSupportWaves(){
  for(let i=supportWaves.length-1;i>=0;i--){
    const wave=supportWaves[i],t=(time-wave.start)/1.05;
    if(t>=1){supportWaves.splice(i,1);continue;}
    const {key,color,radius:r}=wave,soft=reducedFlash.matches;
    const opacity=Math.min(1,(1-t)*3)*(soft?.48:.86);
    ctx.save();ctx.translate(Math.round(wave.x-cam),Math.round(wave.y));
    ctx.globalAlpha=opacity;
    if(r>16){
      ellipseLine(0,0,r,r,"#20243a99",2.3);
      ellipseLine(0,0,r,r,color,1.1);
      if(!soft){
        const spread=r*(1-(1-t)**5);
        ctx.globalAlpha=opacity*.48;
        ellipseLine(0,0,spread,spread,color,2);
      }
      ctx.globalAlpha=opacity;
      for(let j=0;j<32;j++){
        const a=Math.PI*j/16,dx=Math.cos(a),dy=Math.sin(a);
        linePath([[dx*(r-4),dy*(r-4)],[dx*r,dy*r]],color,1);
        if(j%4===0)glint(dx*r,dy*r,4,"#fff5cb");
      }
    }
    // Keep the caster sigil readable even when the outer rim is off-screen.
    ellipseLine(0,-1,21,5,color,1.5);ellipseLine(0,-1,16,3,"#fff7d0",.8);
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4+(soft?0:t*.8),x=Math.cos(a)*21,y=Math.sin(a)*5-2;
      const rise=soft?12:((t+j*.37)%1)*44;
      if(key==="barrier_mage_ward"){
        const h=31+7*Math.cos(a*2);
        linePath([[x,y],[x,y-h],[Math.cos(a+Math.PI/4)*21,Math.sin(a+Math.PI/4)*5-h]],color,1);
        glint(x,y-h,3,"#edfaff");
      }else if(key==="healer_divine_shield"){
        rect(x-2,y-rise-1,5,1.5,color);rect(x,y-rise-3,1.5,6,"#f1ffe4");
      }else if(key==="bard_battle_anthem"){
        rect(x,y-rise,3,2,color);rect(x+2,y-rise-5,1,6,color);rect(x+3,y-rise-5,2,1,"#fff1cf");
      }else glint(x,y-rise,2.6,color);
    }
    ctx.restore();
  }
}


function drawFieldTechniques() {
  if (p.at>0 && p.badgeAction && !p.badgeAction.sk.normalBow && !p.shot) {
    const motion=p.attackMotion, phase=1-p.at/motion.duration;
    const [tx,ty]=weaponPoint(motionPose(motion,phase),weaponShape[p.attackWeapon][0]);
    const [,palette]=skillArt[p.badgeAction.sk.key];
    const charge=clamp(phase/motion.release,0,1);
    drawSpellCel(p.badgeAction.sk.key,0,p.x-cam+p.dir*tx,p.y+ty,11+charge*15,11+charge*15,
      {dir:p.dir,alpha:reducedFlash.matches?.45:.48+.45*charge});
    glint(p.x-cam+p.dir*tx,p.y+ty,2+4*phase/motion.release,skillInks[palette][2]);
  }
  for (const b of techniqueBolts) {
    const [shape,palette] = skillArt[b.sk.key], [dark,mid,bright] = skillInks[palette];
    ctx.save();
    ctx.translate(Math.round(b.x-cam),Math.round(b.y));
    ctx.rotate(Math.atan2(b.vy,b.vx));
    const boost=b.sk.key==="bard_crescendo"?b.touched.size*2:0;
    const length=b.sk.arrow?34:27+boost;
    if (drawSpellCel(b.sk.key,0,0,0,length,b.sk.arrow?16:23+boost,
        {pivotX:b.sk.arrow?.82:.54,alpha:reducedFlash.matches?.75:1})) {
      // A narrowing tail leaves the actual collision point bright and legible.
      linePath([[-length-5,1],[-length*.62,-1],[-length*.4,0]],mid,2);
      ctx.restore();continue;
    }
    if (b.sk.arrow) {
      linePath([[-23,0],[0,0]],bright,2);drawArrow(0,0,mid);
    } else {
      const swirl = shape==="vortex" || shape==="loaded" || shape==="smoke";
      const points=[];
      for (let j=0;j<=10;j++) points.push([-20+j*2,Math.sin(j*.62-time*18)*(swirl?4:2)]);
      linePath(points,dark,4);linePath(points,bright,1.5);
      if (shape==="rest" || shape==="gates" || shape==="bind") {
        ellipseLine(-6,0,3,7,mid,2);ellipseLine(0,0,2,5,bright,1);
      } else glint(0,0,4,bright);
    }
    ctx.restore();
  }
  for (let i=techniqueTrails.length-1;i>=0;i--) {
    const f=techniqueTrails[i], t=(time-f.start)/(f.radius?.48:.22);
    if (t>=1) {techniqueTrails.splice(i,1);continue;}
    if (f.radius) {drawTechniqueBurst(f,t);continue;}
    const [shape,palette]=skillArt[f.sk.key], [dark,mid,bright]=skillInks[palette];
    const x=f.x-cam, tx=f.tx-cam, lift=shape==="quake"?-13:11;
    ctx.save();ctx.globalAlpha=(1-t)*.95;
    if (!reducedFlash.matches) {
      // Two edges of one swept ribbon terminate at the precise contact point.
      const dx=tx-x,dy=f.ty-f.y,side=shape==="fang"?-1:1;
      const rise=side*(shape==="quake"?-17:14)*(1-t);
      const spine=[[x,f.y],[x+dx*.31,f.y+dy*.31+rise],[x+dx*.72,f.y+dy*.72+rise*.66],[tx,f.ty]];
      poly([...spine,[x+dx*.63,f.y+dy*.63+rise-5*(1-t)],[x+dx*.23,f.y+dy*.23+rise*.5]],mid);
      linePath(spine,bright,2);
    }
    const points=[[x,f.y],[x+(tx-x)*.37,f.y+lift],[x+(tx-x)*.76,f.ty+lift*.6],[tx,f.ty]];
    linePath(points,dark,5);linePath(points,mid,3);linePath(points.slice(1),bright,1);
    ctx.restore();
  }
  for (let i=techniqueImpacts.length-1;i>=0;i--) {
    const f=techniqueImpacts[i],t=(time-f.start)/.44;
    if(t>=1){techniqueImpacts.splice(i,1);continue;}
    const actor=f.target, x=f.x+actor.x-f.ox-cam,y=f.y+actor.y-f.oy;
    const [shape,palette]=skillArt[f.sk.key], [,mid,bright]=skillInks[palette];
    if (drawSpellImpact(f,t,x,y)) continue;
    ctx.save();ctx.globalAlpha=1-t;
    if (!spellAtlas.has(f.sk.key)) {
      const frame=reducedFlash.matches ? 6 : Math.min(15,3+Math.floor(t*13));
      const scale=f.scale ?? 1;
      ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.scale(f.dir*scale,scale);
      ctx.drawImage(techniqueFrame(f.sk.key,frame),-44,-38);ctx.restore();
    }
    if (!reducedFlash.matches) drawTechniqueWake({key:f.sk.key,actor,dir:f.dir},t,actor.h);
    if (shape==="quake" || shape==="gates") {
      for (let j=-2;j<=2;j++) {
        const px=x+j*(4+t*4), h=(17-Math.abs(j)*4)*Math.sin(Math.PI*(.2+.8*t));
        poly([[px-3,actor.y],[px+1,actor.y-h],[px+4,actor.y]],mid);
        linePath([[px-2,actor.y],[px+1,actor.y-h]],bright,1);
      }
    } else {
      for(let j=0;j<5;j++) {
        const a=j*2*Math.PI/5+.3, r=3+18*t;
        linePath([[x+Math.cos(a)*r,y+Math.sin(a)*r],[x+Math.cos(a)*(r+5),y+Math.sin(a)*(r+5)]],bright,2);
      }
    }
    ctx.restore();
  }
}

// C attacks share one palette and motif between the shortcut and world renderer.
// All timing comes from the attack record. Drawing either layer never advances a hit.
const {drawWeaponArts,weaponSkillIcon,drawPhantomContact,weaponInks}=(()=>{
  const colors={
    unarmed:skillInks.iron,
    dagger:["#29163f","#9b3ebc","#ff9fea","#fff6ff"],
    sword_1h:skillInks.jade, sword_2h:skillInks.ice,
    axe_1h:skillInks.ember, axe_2h:["#481532","#bb2359","#ff7645","#ffedb7"],
    mace_1h:skillInks.sun, mace_2h:["#302342","#99483c","#ffa344","#fff2a3"],
    bow:["#103448","#188983","#83ffcd","#f8ffed"],
    staff_1h:["#282451","#4d65cd","#88f5ff","#fffbff"],
    staff_2h:["#241849","#7a33cd","#dc92ff","#fff9ff"],
    dice:["#461f3f","#ce3566","#ffba47","#fffdd7"],
  };
  const impactCels={
    dagger:"rogue_backstab",sword_1h:"swordsman_shield_bash",sword_2h:"swordsman_crescent",
    axe_1h:"warrior_cleave",axe_2h:"warrior_death_will",mace_1h:"dwarf_anvil",mace_2h:"dwarf_quake_strike",
    bow:"archer_pierce_arrow",staff_1h:"mage_blink",staff_2h:"mage_focus",dice:"gambler_ricochet",
  };
  const icons=new Map(), tau=Math.PI*2;
  // Local drawing coordinates always point forward, even when the actor faces left.
  function pen(g,palette) {
    const [shadow,body,edge,white]=palette;
    function stroke(pts,ink,width=1,fill=null) {
      g.beginPath();
      for(let i=0;i<pts.length;i++){
        const [x,y]=pts[i];
        g[i?"lineTo":"moveTo"](Math.round(x),Math.round(y));
      }
      if(fill){g.closePath();g.fillStyle=fill;g.fill();}
      if(ink){g.strokeStyle=ink;g.lineWidth=width;g.stroke();}
    }
    function arc(x,y,rx,ry,a=0,b=tau,ink=edge,w=1) {
      const pts=[];
      for(let i=0;i<=24;i++){
        const u=a+(b-a)*i/24;
        pts.push([x+rx*Math.cos(u),y+ry*Math.sin(u)]);
      }
      stroke(pts,ink,w);
    }
    function flare(x,y,s,ink=white) {
      stroke([[x-s*.7,y],[x-s*.18,y-s*.18],[x,y-s],[x+s*.18,y-s*.18],
              [x+s*.7,y],[x+s*.18,y+s*.18],[x,y+s],[x-s*.18,y+s*.18]],null,0,ink);
    }
    function shard(x,y,r) {
      stroke([[x-r,y],[x,y-r*1.25],[x+r,y],[x,y+r*1.25]],shadow,1,body);
      stroke([[x-r*.66,y],[x,y-r*.78],[x+r*.66,y],[x,y+r*.78]],null,0,edge);
      flare(x,y,r*.9);
    }
    function axe(x,y,a) {
      g.save();g.translate(x,y);g.rotate(a);
      stroke([[-5,10],[4,-9]],shadow,5);stroke([[-5,10],[4,-9]],"#ecae58",2);
      stroke([[0,-9],[6,-7],[8,-11],[12,-5],[12,1],[9,6],[3,2],[5,-1],[-2,-5]],shadow,1.5,body);
      stroke([[8,-10],[10,-3],[9,2],[5,2],[9,5],[12,1],[12,-4]],null,0,white);
      stroke([[1,-8],[7,-5],[8,0]],edge,2);
      shard(3,-5,2);g.restore();
    }
    function die(x,y,n,a) {
      g.save();g.translate(x,y);g.rotate(a);
      stroke([[-8,-6],[-6,-8],[6,-8],[8,-6],[8,7],[6,10],[-6,10],[-8,7]],shadow,1.5,body);
      stroke([[-7,-5],[-5,-7],[5,-7],[7,-5],[7,5],[5,7],[-5,7],[-7,5]],edge,1.5,white);
      g.fillStyle=n===1 || n===6 ? body : shadow;
      const pip=(u,v)=>g.fillRect(u-1,v-1,3,3);
      if(n%2)pip(0,0);
      if(n>1){pip(-4,-4);pip(4,4);}
      if(n>3){pip(4,-4);pip(-4,4);}
      if(n===6){pip(-4,0);pip(4,0);}
      g.restore();
    }
    function sight(x,y,r) {
      arc(x,y,r,r,0,tau,shadow,3);arc(x,y,r,r);
      for(const sign of [-1,1]){
        stroke([[x+sign*(r+4),y],[x+sign*(r-3),y]],white,2);
        stroke([[x,y+sign*(r+4)],[x,y+sign*(r-3)]],white,2);
      }
      flare(x,y,3);
    }
    function blade(x,y,dx,dy,w) {
      const h=Math.hypot(dx,dy)||1, nx=-dy/h*w, ny=dx/h*w;
      const a=[x+dx*.42+nx,y+dy*.42+ny], b=[x+dx*.32-nx,y+dy*.32-ny];
      stroke([[x,y],a,[x+dx,y+dy],b],shadow,1.5,body);
      stroke([[x,y],b,[x+dx,y+dy]],null,0,edge);
      stroke([[x,y],[x+dx,y+dy]],white,1.5);
    }
    return {stroke,arc,flare,shard,axe,die,sight,blade};
  }
  function weaponSkillIcon(family) {
    if(icons.has(family))return icons.get(family);
    const icon=document.createElement("canvas"),palette=colors[family]||skillInks.iron;
    icon.width=icon.height=56;
    const g=icon.getContext("2d"),[dark,mid,bright,white]=palette;
    const {stroke,arc,flare,shard,axe,die,sight,blade}=pen(g,palette);
    g.translate(28,28);g.lineJoin="bevel";
    const glow=g.createRadialGradient(2,2,1,0,0,32);
    glow.addColorStop(0,mid);glow.addColorStop(.76,dark);glow.addColorStop(1,"#130f24");
    g.fillStyle=glow;g.fillRect(-28,-28,56,56);
    for(let i=0;i<15;i++){
      const a=tau*i/15, c=Math.cos(a),s=Math.sin(a);
      stroke([[c*10,s*10],[c*34,s*34]],mid+"70",i%3+1);
      if(i%3===0)flare(c*21,s*21,2,bright);
    }
    switch(family) {
      case "dagger":
        for(const y of [-9,0,9])stroke([[-24,y+7],[-4,y-1],[11,y-4]],bright,2);
        blade(-10,10,30,-28,6);flare(14,-13,7);break;
      case "sword_1h":
        g.rotate(-.54);
        for(let i=-1;i<=1;i++){
          const y=i*11,x=i===0?23:17;
          const edge=[[-20,y+6],[-9,y-1],[6,y-4],[x,y-3]];
          stroke([...edge,[-5,y+4]],dark,2,i===0?"#ffca65":bright);
          stroke(edge,white,2);
        }
        flare(13,-2,7);flare(-12,10,4);break;
      case "sword_2h":
        arc(0,0,22,18,-1.6,2.3,bright,3);arc(1,2,17,12,-1.4,2.7,white);
        blade(-14,14,34,-35,8);stroke([[-20,5],[-6,19]],"#ffcd72",4);flare(-12,12,6);break;
      case "axe_1h":case "axe_2h":
        g.rotate(-.36);
        for(let i=0;i<3;i++)arc(0,(i-1)*6,22-i*2,8,i*2,i*2+4.9,i===1?white:bright,i+1);
        if(family==="axe_1h"){g.scale(1.45,1.45);axe(-2,0,-.4);}
        else {axe(-11,-1,-1.1);axe(10,1,2.04);}
        break;
      case "mace_1h":case "mace_2h":
        for(let s=-2;s<=2;s++)blade(3,13,10*s,6-4*Math.abs(s),3);
        g.rotate(family==="mace_1h"?-.85:.45);
        stroke([[0,18],[0,-9]],dark,8);stroke([[0,18],[0,-9]],bright,4);
        const w=family==="mace_1h"?12:18;
        stroke([[-w,-16],[w,-16],[w,-1],[-w,-1]],dark,2,mid);
        for(const s of [-1,1])stroke([[s*(w-3),-15],[s*(w-3),-1]],white,5);
        shard(0,-8,6);flare(w,-14,6);break;
      case "bow":
        sight(3,-3,15);blade(-22,21,36,-33,3);
        stroke([[5,-14],[17,-17],[14,-5],[11,-11]],dark,1,white);break;
      case "staff_1h":
        arc(0,0,17,17,0,tau,bright,2);
        stroke([[0,-15],[15,9],[-15,9],[0,-15]],white,2);
        for(const [x,y] of [[0,-15],[15,9],[-15,9]])shard(x,y,7);
        flare(0,1,6);break;
      case "staff_2h":
        g.rotate(-.68);arc(-13,0,7,17,0,tau,bright,3);
        for(const [w,ink] of [[14,mid],[8,bright],[3,white]])stroke([[-13,0],[31,0]],ink,w);
        flare(-12,0,12);flare(14,0,7);break;
      case "dice":
        g.scale(1.25,1.25);die(-8,2,6,-.34);die(8,-4,6,.36);flare(1,-11,6);break;
      default:shard(0,0,14);
    }
    g.strokeStyle="#f7d390";g.lineWidth=1;g.strokeRect(-27.5,-27.5,55,55);
    const url=icon.toDataURL();
    icons.set(family,url);
    return url;
  }
  // A single edge at full reach on contact, peeling into a thinner afterimage.
  // The near end is the drawn dagger. The far end is the same sweep used for damage.
  function drawPhantomTrace(fx,dx,dy,t,soft) {
    if(fx.finish)ctx.scale(1,.78);
    if(fx.pass && !soft){
      // Ghosts use complete painted dagger poses, anchored to the original crossing.
      for(let i=0;i<3;i++){
        ctx.save();
        ctx.translate(Math.round(dx*(.13+i*.31)),15);
        ctx.globalAlpha*=Math.max(0,.38-.51*t)*(1-i*.16);
        drawHeldSprite("dagger",10,true,playerTemplate(),hero.gear.job_eq,true);
        ctx.restore();
      }
    }
    const {index,finish}=fx, side=index%2?-1:1;
    const {stroke,flare}=pen(ctx,colors.dagger);
    const violet="#7433e7", pink="#ff51bc", ice="#68edff", core="#fffaff";
    const edge=side>0?pink:ice, echo=side>0?ice:pink;
    const fade=1-t*t, peel=soft?0:t*t;
    ctx.globalAlpha*=fade;
    function streak(offset,bend,width,tint,alpha) {
      ctx.save();
      ctx.globalAlpha*=alpha;
      const points=(u,h)=>[u*dx,dy*u+offset*(1-u)+bend*4*u*(1-u)+h*width];
      const tail=.68*peel, tip=1-.08*t;
      const rim=(s)=>[points(tail,0),points(.26+tail*.7,-.78*s),
        points(.53+tail*.5,-s),points(tip,0),points(.55+tail*.46,.54*s),points(.25+tail*.75,.36*s)];
      stroke(rim(1.3),"#311158",1.1,violet);
      stroke(rim(1),null,0,tint);
      stroke([points(tail,0),points(.5+tail*.5,-.55),points(tip,0),points(.39+tail*.55,.11)],null,0,core);
      ctx.restore();
    }
    if(!soft){
      const offset=side*(4+index%3+5*peel);
      stroke([[1,offset],[dx*.45,dy*.45+offset],[dx*.8,dy*.8+offset*.4]],echo,1);
      stroke([[4,-offset*.6],[dx*.48,dy*.48-offset*.5]],edge,1);
      if(finish){
        streak(-dy*2,3,2.4,echo,.92);
        const cx=dx*.62, cy=dy*.62;
        for(const s of [-1,1]){
          const k=1-.4*t;
          const cut=[[cx-9*k,cy-10*k*s],[cx+1,cy-s],[cx+8*k,cy+10*k*s],[cx-1,cy+s]];
          stroke(cut,s>0?pink:ice,1.5,core);
        }
      }
    }
    streak(0,side*(1+peel*6), (finish?4.6:3.1)*(1-.68*t),edge,1);
    if(!soft){
      for(let j=0;j<(finish?6:3);j++){
        const u=(.2+.3*j+.13*index)%.78 + .2*t;
        const x=Math.round(u*dx),y=Math.round(u*dy+(j%2?side:-side)*(3+(j%3)+5*t));
        ctx.fillStyle=j%2?echo:core;
        ctx.fillRect(x,y,1+(j%2),1);
      }
      flare(dx-1,dy,(finish?5:3)*(1-t),core);
    }
  }
  function drawPhantomContact({index,finish},age){
    const t=age/(finish?.26:.155);
    if(t>=1)return;
    const {stroke,flare}=pen(ctx,colors.dagger);
    const soft=reducedFlash.matches,side=index%2?-1:1;
    const rim=side>0?"#ff63ce":"#63eeff";
    const burst=1-(1-t)**3;
    ctx.globalAlpha*=1-t*t;
    if(!soft){
      // Fragments fan out from each confirmed contact, never from an empty swing.
      const n=finish?8:4;
      for(let j=0;j<n;j++){
        const a=(j/n+.08+.037*index)*tau;
        const x=Math.cos(a),y=Math.sin(a);
        const r=(finish?17:11)*(j%2?.72:1);
        const head=r*(.4+.6*burst),tail=head-(1-t)*(j%2?4:7);
        stroke([[x*tail,y*tail],[x*head,y*head]],j%2?rim:"#fffaff",1.2);
        if(j%2)flare(x*head,y*head,1.7*(1-t),rim);
      }
    }
    const r=(finish?12:8)*(1-t);
    ctx.scale(side,1);
    const ray=(scale,tint)=>stroke([[-.56*r*scale,r*scale],[-1,-1*scale],
      [.56*r*scale,-r*scale],[1,scale]],null,0,tint);
    ray(1.22,rim);ray(.9,"#fffaff");
    flare(0,0,r*.57,"#fffbd2");
  }
  // In local forward coordinates the tip reaches the collision edge at contact.
  // Trim from the trailing end as the blade passes through, reversing cut two.
  function drawGale(cut,reach,t,soft){
    const palette=colors.sword_1h,[dark,mid,mint,white]=palette;
    const {stroke,flare}=pen(ctx,palette);
    const finish=cut===2, sign=cut===1?-1:1, gold="#ffdb78";
    const u=soft?0:t, peel=Math.max(0,(u-.11)/.89);
    ctx.globalAlpha*=Math.min(1,(1-t)*1.65);
    const rim=[],core=[],inner=[];
    for(let i=0;i<=24;i++){
      const a=i/24,v=peel+(1-peel)*a;
      const arc=2*v-1;
      const x=finish ? 7+(reach-7)*v : reach-(arc<0?reach-12:cut===1?24:13)*arc*arc;
      const y=finish ? -2+5*v-8*Math.sin(v*Math.PI) : cut===1 ? 11-28*v : -20+32*v;
      const w=(finish?9:6)*Math.sin(a*Math.PI)*(1-.5*u);
      rim.push([x,y]);
      core.unshift([x-(finish?0:w*.35),y+(finish?w*.32:sign*w*.26)]);
      inner.unshift([x-(finish?0:w),y+(finish?w:sign*w*.63)]);
    }
    stroke([...rim,...inner],dark+"bb",1,mid+"cf");
    stroke([...rim,...core],mint,1,white);
    stroke(rim.slice(3,22),white,1);
    if(finish){
      stroke([[10,5],[reach*.62,2-3*u],[reach-1,3],[reach*.55,5-3*u]],null,0,gold);
      stroke([[14,-7],[reach*.63,-12+3*u],[reach,3]],mint,1);
      flare(reach-2,3,6-3*u,gold);
    }else{
      const [x,y]=rim[12];
      stroke([[12,sign*-11],[x-14,y-sign*6],[x,y],[x-14,y-sign*4]],null,0,mint);
    }
    if(!soft)for(let i=0;i<(finish?7:4);i++){
      const x=9+(reach-20)*((i*5%7)/7)+9*u;
      const y=(i%2?1:-1)*(3+i+6*u)*sign-2;
      stroke([[x-4,y-sign],[x,y]],i%2?mint:white);
      flare(x,y,(finish?3:2)*(1-u),finish?gold:white);
    }
  }
  function quakeRidge(radius,t,soft){
    const {stroke,arc,flare}=pen(ctx,colors.mace_2h);
    const [dark,rock,lava,hot]=colors.mace_2h;
    const front=soft?1:Math.min(1,.24+t*3.4);
    ctx.globalAlpha*=Math.min(1,2.1*(1-t));
    arc(0,0,radius*front,5,0,tau,lava,1);
    for(const side of [-1,1]){
      const seam=[[0,0]];
      for(let i=1;i<=22;i++){
        const u=i/22;
        if(u>front)break;
        const x=side*radius*u;
        const y=3*Math.sin(i*1.9+side);
        const local=clamp((t-u*.17)*1.32,0,1);
        seam.push([x,y]);
        if(i%4===2){
          const h=(1-u*.45)*(soft?12:4+21*Math.sin(Math.PI*Math.sqrt(local)))*(1-t);
          const peak=[x+side*4,-h];
          stroke([[x-7,1],peak,[x+6,0]],dark,2,rock);
          stroke([[x-6,1],peak,[x-1,0]],null,0,lava);
          stroke([[x-5,0],peak],hot,1);
          if(!soft){
            const lift=Math.sin(Math.PI*local)*(12+8*Math.cos(i));
            const px=x+side*10*local, py=-h-lift;
            stroke([[px-2,py],[px,py-3],[px+2,py],[px+1,py+2]],dark,1,rock);
            flare(px+4,py-3,3*(1-local),hot);
          }
        }
        if(i%5===1)stroke([[x,y],[x+side*2,y+4],[x+side*8,y+6]],rock,1);
      }
      stroke(seam,dark,4);stroke(seam,lava,2);stroke(seam,hot,1);
    }
    flare(0,-4,soft?5:17*(1-t)**3,hot);
  }
  function chargeGround(x,y,q,age,soft){
    const {stroke,flare,arc}=pen(ctx,colors.mace_2h);
    ctx.save();
    ctx.translate(Math.round(x-cam),Math.round(y));
    ctx.globalAlpha*=.4+.6*q;
    const wave=soft?0:Math.sin(age*58)*q;
    arc(0,0,14+q*15,2+wave,0,tau,"#ffb461",1);
    for(const s of [-1,1])for(let i=0;i<3;i++){
      const x=s*(8+i*8),y=-2-(i+2)*q+wave*(i%2?2:-2);
      stroke([[x-2,y],[x,y-2],[x+2,y+1]],"#442634",1,"#c87548");
      if(q>.5)flare(x+s*3,y-4*(1+q),1.5,"#fff1a5");
    }
    ctx.restore();
  }
  function drawWeaponArts(behind) {
    if(!weaponArts.length)return;
    for(const fx of weaponArts) {
      const {family,kind,start,duration,x,y,dir=1}=fx;
      const t=(time-start)/duration;
      if(!(t>=0 && t<1) || !colors[family])continue;
      if(behind && kind!=="spin" && kind!=="orbit")continue;
      const soft=reducedFlash.matches, age=soft?0:time-start;
      const q=clamp(fx.progress??t,0,1), aim=family==="bow" && kind==="charge";
      if(kind==="charge" && family==="mace_2h")chargeGround(p.x,p.y,q,age,soft);
      const palette=aim && fx.perfect ? skillInks.sun : colors[family];
      if(kind==="reach"){
        drawReachLight(x,y,dir,palette,Math.min(1,(1-t)*1.8));
        continue;
      }
      const [dark,mid,bright,white]=palette;
      const {stroke,arc,flare,shard,axe,die,sight,blade}=pen(ctx,palette);
      const dx=((fx.tx??x)-x)*dir,dy=(fx.ty??y)-y;
      const r=fx.radius||20;
      ctx.save();
      ctx.translate(Math.round(x-cam),Math.round(y));ctx.scale(dir,1);
      ctx.lineJoin="bevel";
      ctx.globalAlpha=soft?.70:1;
      if(kind==="strike" || kind==="hit")ctx.globalAlpha*=Math.min(1,2.2*(1-t));
      if(kind==="spin") {
        // One turn per damage pulse. Draw the rear and front halves around the body.
        const phase=age*tau/fx.period;
        ctx.beginPath();ctx.rect(-r-5,0,2*r+10,behind?-22:22);ctx.clip();
        for(let i=0;i<2;i++) {
          const a=phase+i*Math.PI;
          arc(0,0,r,12,a-2.45,a,dark,6);
          arc(0,0,r,12,a-2.55,a,mid,4);
          arc(0,0,r,12,a-1.78,a,bright,2);
          arc(0,0,r-5,9,a-1.5,a,white,1);
          flare(r*Math.cos(a),12*Math.sin(a),5);
          if(!soft)for(let j=1;j<=3;j++){
            const rad=a-.64*j;
            flare((r-2)*Math.cos(rad),15*Math.sin(rad),3-j*.5);
          }
        }
      } else if(kind==="orbit") {
        // Each crystal passes behind its owner at the far side of its orbit.
        for(let i=0;i<3;i++){
          const a=age*3.1+i*tau/3, front=Math.sin(a);
          if((front<0)!==behind)continue;
          arc(0,-4,23,10,a-.72,a,bright,1);
          shard(23*Math.cos(a),-4+front*10,4+front);
        }
      } else if(kind==="charge") {
        if(aim){
          // Charge at the bow grip. No reticle is placed in front of the arrow.
          const r=9-4*q;
          arc(0,0,r,r,0,tau,bright,1);
          if(fx.perfect)flare(0,0,6);
        } else {
          const s=5+7*q;
          arc(0,0,s,s,0,tau,dark,3);
          arc(0,0,s,s,-Math.PI/2,tau*(q-.25),bright,2);
          for(let i=0;i<4;i++){
            const a=i*tau/4+age*5;
            flare(Math.cos(a)*s,Math.sin(a)*s,2+q*2);
          }
          flare(0,0,s*.65,bright);
        }
      } else if(kind==="hook"){
        const reach=Math.max(0,dx-16),lead=reach*(soft?.6:1-(1-t)**2);
        ctx.globalAlpha*=1-t;
        for(const side of [-1,1]){
          stroke([[lead*.5,side*8],[lead,side*4],[reach,side*3+dy]],mid,2);
          stroke([[lead*.5,side*8],[lead,side*4],[reach,side*3+dy]],bright,1);
          stroke([[lead-6,side*8],[lead+2,side*4],[lead-4,0]],white,1);
        }
      } else if(kind==="flight") {
        if(family==="axe_1h"){
          if(fx.returning)for(const s of [-1,1]){
            stroke([[-22,8*s],[-9,6*s],[1,0]],mid,2);
            stroke([[-19,8*s],[-8,6*s],[1,0]],white,1);
          }
          arc(0,0,12,12,age*26,age*26+4,mid,3);
          arc(0,0,13,13,age*26,age*26+3,bright);
          axe(0,0,age*26);
        } else if(family==="bow") {
          blade(-48,0,48,0,3);
          drawArrow(-9,0,bright);
          for(const s of [-1,1])stroke([[-38,6*s],[-22,4*s],[-7,s]],bright);
          flare(-3,0,5);
        } else if(family==="dice") {
          die(-6,Math.sin(12*age)*6,fx.face1,age*12);
          die(6,-Math.sin(12*age)*6,fx.face2,-age*12);
        } else {
          blade(-20,0,20,0,3);shard(0,0,5);
        }
      } else if(kind==="beam") {
        // Keep the axis pinned to the sampled contact segment. Ripples run inside it.
        const length=Math.hypot(dx,dy), width=5+3*t;
        ctx.rotate(Math.atan2(dy,dx));
        for(const [size,ink] of [[width*2,dark+"cc"],[width*1.7,mid],[width,bright],[2,white]])
          stroke([[0,0],[length,0]],ink,size);
        for(const s of [-1,1]){
          const line=[];
          for(let i=0;i<=32;i++)line.push([length*i/32,s*(width+Math.sin(i*.82-age*tau/fx.period)*2)]);
          stroke(line,bright,1);
        }
        arc(3,0,5,12,0,tau,bright,2);
        flare(3,0,10);flare(length,0,8);
      } else if(kind==="strike" && family==="mace_2h") {
        quakeRidge(r,t,soft);
      } else if(kind==="strike" && family==="mace_1h") {
        blade(0,-9,dx,dy+9,5);
        for(const s of [-1,1]){
          stroke([[dx+s*2,dy-13],[dx+s*11,dy-8],[dx+s*8,dy+5],[dx+s*2,dy+10],[dx+s*4,dy],[dx,dy-3]],dark,2,mid);
          stroke([[dx+s*2,dy-12],[dx+s*9,dy-7],[dx+s*8,dy]],bright,2);
        }
        flare(dx,dy,10);
      } else if(kind==="strike" && family==="dice") {
        die(-8,-10,fx.face1,-.26);die(8,-10,fx.face2,.26);
        flare(0,-16,5);
      } else if(kind==="gale") {
        drawGale(fx.cut,dx,t,soft);
      } else if(kind==="strike" && family==="dagger") {
        drawPhantomTrace(fx,dx,dy,t,soft);
      } else if(kind==="strike" && family.startsWith("sword")) {
        const heavy=family==="sword_2h", height=(heavy?21:15)*(soft?1:.85+.32*t);
        // The leading edge is already at the sampled reach on frame zero.
        const rim=[],inside=[];
        for(let i=-8;i<=8;i++){
          const u=i/8, x=dx*(1-.74*u*u), y=dy+height*u;
          rim.push([x,y]);
          inside.unshift([x-(heavy?12:7)*(1-u*u)*(1-t),y+3*(1-u*u)]);
        }
        stroke([...rim,...inside],dark,2,mid);
        stroke(rim,bright,3);
        stroke(rim.slice(2,15),white,1);
        if(heavy)blade(0,dy,dx,0,4);
        else blade(0,14,dx*.88,dy-27,3);
        if(!soft)for(let j=-2;j<=2;j++){
          const u=j*.36+t*.15;
          flare(dx*(.89-.74*u*u)-t*8,dy+height*u,2.8-t);
        }
        flare(dx-2,dy,7);
      } else {
        const jackpot=family==="dice" && fx.face1===6 && fx.face2===6;
        const size=jackpot?24:12;
        if(!soft){
          // Borrow the matching job's painted contact and breakup poses beneath the sparks.
          const frame=t<.26?1:t<.62?2:3;
          drawSpellCel(impactCels[family],frame,0,0,size*3.1,size*2.8,{alpha:.82});
          for(let i=0;i<6;i++) {
            const a=tau*i/6+.3, rr=size*(.6+t)*(i%2?.75:1.2);
            blade(Math.cos(a)*rr*.35,Math.sin(a)*rr*.35,Math.cos(a)*rr*.65,Math.sin(a)*rr*.65,2);
          }
        }
        arc(0,0,size*(.48+t),size*(.48+t),0,tau,bright,1);
        flare(0,0,size*(1-t));
        if(family==="dice" && fx.face1 && fx.face2) {
          die(-9,-14,fx.face1,-.1);die(9,-14,fx.face2,.1);
          if(jackpot)flare(0,-25,7);
        }
      }
      ctx.restore();
    }
  }
  return {drawWeaponArts,weaponSkillIcon,drawPhantomContact,weaponInks:colors};
})();
