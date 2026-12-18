// Each row has four hand-directed poses: ignition, contact, expansion and debris.
// Sizes are world units; the same pivot and grid apply across all frames in a row.
const spellRows = [
  ["swordsman_shield_bash","swordsman_armor_rend","warrior_berserk","warrior_death_will"],
  ["dwarf_iron_wall","dwarf_quake_strike","rogue_backstab","rogue_smoke_bomb"],
  ["mage_mana_burst","mage_mana_drain","healer_holy_light","healer_divine_shield"],
  ["archer_aim","archer_pierce_arrow","tactician_analysis","tactician_formation_break"],
  ["bard_battle_anthem","bard_silence_song","barrier_mage_barrier","barrier_mage_reflect"],
  ["gambler_turn_the_table","gambler_loaded_dice","royal_surge","royal_comet"],
  ["royal_fountains","royal_bubbles","mirasa_fan","mirasa_fault"],
  ["mirasa_snipe","mirasa_spikes"],
  ["swordsman_dash","swordsman_crescent","warrior_charge","warrior_cleave"],
  ["dwarf_roll","dwarf_anvil","rogue_shadow_step","rogue_veil"],
  ["mage_blink","mage_focus","healer_wing","healer_judgment"],
  ["archer_retreat","archer_blast_arrow","tactician_feint","tactician_command"],
  ["bard_waltz","bard_crescendo","barrier_mage_gate","barrier_mage_ward"],
  ["gambler_shuffle","gambler_ricochet","holyblade_pierce","holyblade_bulwark"],
];
const spellAtlas = new Map();
for (const [sheet, rows] of spellRows.entries()) {
  const image = sceneSurface("assets/vfx/first-job-arts/arts-" + sheet + ".webp","low");
  for (const [row,key] of rows.entries()) spellAtlas.set(key,{image,row});
}

// x,y is the visual pivot. A traveling missile anchors near the leading edge,
// so the strong highlight coincides with the server/projectile contact point.
function drawSpellCel(key, frame, x, y, width, height, options = {}) {
  const source = spellAtlas.get(key);
  if (!source?.image.complete || !source.image.naturalWidth) return false;
  const {image,row} = source, cell=image.naturalWidth/4;
  const {dir=1, angle=0, alpha=1, pivotX=.5, pivotY=.5} = options;
  ctx.save();
  ctx.translate(Math.round(x),Math.round(y));
  if (angle) ctx.rotate(angle);
  if (dir<0) ctx.scale(-1,1);
  ctx.globalAlpha *= alpha;
  ctx.drawImage(image,frame*cell,row*cell,cell,cell,
    Math.round(-width*pivotX),Math.round(-height*pivotY),width,height);
  ctx.restore();
  return true;
}

function drawSpellImpact(fx,t,x,y) {
  const key=fx.sk.key, shape=skillArt[key][0];
  const soft=reducedFlash.matches;
  const ground=shape==="quake" || shape==="gates";
  const size=(ground ? 70 : shape==="nova" ? 75 : shape==="chart" ? 46 : 57)*(fx.scale ?? 1);
  // Contact starts on the impact pose, including on a peer's interpolated target.
  const frame=soft?1:t<.25?1:t<.62?2:3;
  const scale=soft?1:.93+.19*Math.min(t*3,1)+.08*t;
  return drawSpellCel(key,frame,x,ground?fx.target.y+1:y,size*scale,size*scale,
    {dir:fx.dir,pivotY:ground ? .86:.52,alpha:(soft ? .65:1)*Math.min(1,(1-t)*3)});
}

function drawSpellAura(fx,t,height) {
  const soft=reducedFlash.matches;
  if (fx.key.startsWith("royal_") || fx.key.startsWith("mirasa_")) {
    // A real hostile hit produces a short, local contact accent. Ground eruptions
    // themselves stay at the announced impact zones.
    const age=t*2;
    if(age>=1)return true;
    const frame=soft?2:age<.45?2:3;
    return drawSpellCel(fx.key,frame,fx.actor.x-cam,fx.actor.y-height*.5,34,31,
      {dir:fx.dir,alpha:(soft ? .55:.82)*(1-age)});
  }
  if(fx.origin && !soft && t<.63 && !fx.key.startsWith("royal_")){
    const [ox,oy]=fx.origin;
    drawSpellCel(fx.key,t<.25?0:3,ox-cam,oy,42,42,{dir:fx.dir,alpha:.82*(1-t/.63)});
  }
  const size=fx.key==="warrior_death_will" || fx.key==="healer_divine_shield" ? 78 : 65;
  const frame=soft?1:t<.16?0:t<.44?1:t<.75?2:3;
  const scale=soft?1:.77+.3*Math.sin(Math.min(t*3,1)*Math.PI/2);
  return drawSpellCel(fx.key,frame,fx.actor.x-cam,fx.actor.y-height*.56,
    size*scale,size*scale,{dir:fx.dir,alpha:(soft ? .63:.94)*Math.min(1,(1-t)*4)});
}

function bossCastArt(m,c) {
  if(c.art)return c.art;
  if (m.type.id===royalSlimeId) {
    if(c.kind==="shock")return c.offsets?.length>1?"royal_fountains":"royal_surge";
    return c.spreads?.length>1?"royal_bubbles":"royal_comet";
  }
  if(m.type.id===9) {
    if(c.kind==="shock")return c.offsets?.length>1?"mirasa_spikes":"mirasa_fault";
    return c.kind==="arrow"?"mirasa_snipe":"mirasa_fan";
  }
  return null;
}

function drawBossCharge(m,c,progress) {
  const key=bossCastArt(m,c);
  if (!key) return;
  const soft=reducedFlash.matches,charging=Math.min(1,progress*1.4);
  const x=m.x-cam,y=m.y-m.h*.55;
  const ink=m.type.id===royalSlimeId?"#b2f5ff":"#ffca83";
  const dir=Math.sign(c.x-m.x)||m.dir;
  const px=x+dir*(m.bodyRadius+4),size=soft?27:19+charging*19;
  // The cue is beside the monster. The target lane remains readable until release.
  if(!soft) {
    for(let i=0;i<5;i++) {
      const u=(progress*1.7+i/5)%1, a=i*2.4+progress*.65, r=5+17*(1-u);
      rect(px+Math.cos(a)*r,y+Math.sin(a)*r,2,2,ink);
    }
  }
  const radius=8+charging*10;
  ellipseLine(px,y,radius,radius*.77,ink,1);
  if(!drawRite(key,px,y,size,size,{dir,alpha:.45+.48*charging}))
    drawSpellCel(key,0,px,y,size,size,{dir,alpha:.72});
}

// Field snapshots keep the shot kind, velocity and footprint, even for clients
// arriving mid-cast. Resolve the two otherwise identical royal spell variants
// against the pattern definition rather than a previous animation on this client.
function bossShotArt(shot) {
  if(shot.art)return shot.art;
  const id=shot.owner.type.id;
  if(id===royalSlimeId){
    const bubbles=bossCastPatterns[id].find(pattern=>pattern.kind==="spell" && pattern.spreads);
    return Math.abs(Math.hypot(shot.vx,shot.vy)-bubbles.speed)<1 ? "royal_bubbles":"royal_comet";
  }
  if(id===9)return shot.kind==="arrow"?"mirasa_snipe":"mirasa_fan";
  return null;
}
function drawCitadelCast(m,c,q){
  const lightning=c.art==="golem_pillars",locked=c.left<=castLockTime;
  const color=lightning?"#bfacff":"#ff9550";
  ctx.save();
  caption(c.name,m.x-cam,m.y-142,"#fff4cb",9);
  // Only ground attacks have a footprint. Projectiles have no guide lines.
  if(c.kind==="shock")for(const center of shockCenters(c)){
    const x=Math.round(center-cam),y=c.y-2,r=c.radius;
    if(x+r<0 || x-r>view.width)continue;
    ctx.save();ctx.translate(x,y);
    ctx.fillStyle=lightning?"#58059899":"#b3251877";
    ellipseLine(0,0,r,5,"#321633",3);ctx.fill();
    ellipseLine(0,0,r,5,locked?"#fff8bf":color,1.5);
    ellipseLine(0,0,r*(1-q),4*(1-q),color,1);
    for(const side of [-1,1]){
      const u=side*(r-2);
      poly([[u,-2],[u-3,-9],[u+3,-9]],locked?"#fff9bc":color);
    }
    if(lightning && locked){
      for(let i=-2;i<=2;i++)glint(i*7,-7-((i*11+q*140)%24),2,"#fff6ff");
    }else if(locked){
      const fall=1-c.left/castLockTime;
      ctx.translate(0,Math.round((-y-34)*(1-fall*fall)-18));
      for(const i of [-12,-4,6,14]){
        const h=25+Math.abs(i*7)%16;
        poly([[i-5,-5],[i,-h],[i+4,-4]],"#ffa64eb0");
      }
      poly([[-21,5],[-16,-16],[5,-22],[19,-12],[21,8],[8,19],[-13,16]],"#331935");
      poly([[-18,5],[-14,-14],[5,-19],[17,-10],[18,7],[7,16],[-11,13]],"#925069");
      poly([[-14,-14],[5,-19],[17,-10],[7,-6],[-7,-5],[-18,5]],"#ef9970");
      poly([[7,-6],[17,-10],[18,7],[7,16],[-11,13],[5,6]],"#553146");
      linePath([[-14,11],[-6,5],[-9,-3],[2,-13],[0,-5],[10,1],[5,13]],"#ff993f",3);
      linePath([[-14,11],[-6,5],[-9,-3],[2,-13],[0,-5],[10,1],[5,13]],"#fff8b5");
    }
    ctx.restore();
  }
  ctx.restore();
}
function drawCitadelBolt(w,t){
  const soft=reducedFlash.matches,x=Math.round(w.x-cam);
  ctx.save();ctx.translate(x,w.y);
  ctx.globalAlpha=(soft?.64:1)*Math.max(0,1-t*1.9);
  ctx.fillStyle="#a588ff55";ctx.fillRect(-w.r,-w.height,2*w.r,w.height);
  const phase=soft ? 0 : Math.floor(t*16);
  const points=[[0,0]];
  for(let i=1;i<=18;i++){
    const dx=Math.round(Math.sin(i*2.8+phase+x)*10);
    points.push([dx,-i*w.height/18]);
    if(i%3===1)linePath([[dx,-i*13],[dx/2,-i*13-10],[Math.sign(dx)*18,-i*13-24]],"#cba4ff",2);
  }
  for(const [color,width] of [["#742ef990",15],["#bfa7ff",7],["#fffdf5",3]])linePath(points,color,width);
  ctx.globalAlpha=(1-t)*(soft?.6:1);
  ellipseLine(0,-2,w.r,5,"#fff7ce",2);
  for(let i=-2;i<=2;i++)glint(i*8,-6-(1-Math.abs(i)*.4)*52*t,10*(1-t),"#fcf5ff");
  ctx.restore();
}
function drawCitadelMissile(s){
  if(s.y>=groundY || s.life<=0)return;
  const core=s.art==="golem_core";
  ctx.save();ctx.translate(Math.round(s.x-cam),Math.round(s.y));ctx.rotate(Math.atan2(s.vy,s.vx));
  if(core){
    const lift=reducedFlash.matches?0:Math.round(Math.sin(s.life*19)*3);
    poly([[-25,lift],[-9,-6],[-12,-9],[4,-6],[8,0],[4,6],[-14,8],[-10,4]],"#a12858");
    poly([[-19,lift],[-2,-6],[5,-4],[7,0],[5,4],[-2,6]],"#ff9833");
    ellipseLine(0,0,5,5,"#ffec80",2);glint(0,0,7,"#ffffdd");
  }else{
    poly([[-10,0],[-3,-7],[9,0],[-3,7]],"#342256");
    poly([[-8,0],[-3,-5],[7,0],[-3,5]],"#6095ff");
    poly([[-8,0],[-3,-5],[7,0],[-3,1]],"#a4fdff");
    linePath([[-5,0],[4,0]],"#ffffff",2);
  }
  ctx.restore();
}
function drawBossMissile(s) {
  if(s.art==="golem_core" || s.art==="golem_shards"){drawCitadelMissile(s);return true;}
  const key=bossShotArt(s);
  if(!key)return false;
  const soft=reducedFlash.matches, size=key==="mirasa_snipe"?46:key==="royal_comet"?40:key==="mirasa_fan"?32:21;
  const age=2.5-s.life, angle=Math.atan2(s.vy,s.vx);
  // Keep a stable flight silhouette and animate the wake behind the live hit point.
  const x=s.x-cam,y=s.y;
  if(!soft){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    const ink=s.owner.type.id===royalSlimeId?enemyInks.slime:enemyInks.fan;
    for (const side of [-1,1]) {
      const points=[];
      for(let j=0;j<7;j++){
        const u=j/6;
        points.push([-4-size*u,side*(1-u)*3+Math.sin(age*14-u*4)*3*u]);
      }
      linePath(points,ink[side===1?1:2],1);
    }
    ctx.restore();
  }
  if(drawRite(key,x,y,size,24,{angle,pivotX:key==="royal_bubbles" ? .5:.90}))return true;
  return drawSpellCel(key,1,x,y,size,size*.76,{angle,pivotX:key==="royal_bubbles" ? .5:.79,alpha:soft ? .8:1});
}
function bossWaveArt(w) {
  if(w.art)return w.art;
  if(w.royal)return w.r===bossCastPatterns[royalSlimeId].find(c=>c.offsets)?.radius?"royal_fountains":"royal_surge";
  if(regions[roomId]?.bossId!==9)return null;
  return w.r===bossCastPatterns[9].find(c=>c.offsets)?.radius?"mirasa_spikes":"mirasa_fault";
}

function drawBossFloorCue(m, cast, x, progress) {
  if (!arenaBosses.has(m.type.id)) return;
  const royal=m.type.id===royalSlimeId, y=cast.y, r=cast.radius;
  const locked=cast.left<=castLockTime;
  const color=royal?"#a4f5ef":"#ffc47c";
  ctx.save();
  ctx.globalAlpha=locked ? .87:.55;
  if(royal) {
    // Each pool stays inside its own warned interval, including the double fountain.
    const swell=reducedFlash.matches ? .72:.3+.65*progress;
    for(const side of [-1,1]) {
      const cx=x+side*r*.38;
      ellipseLine(cx,y-3,Math.max(3,r*.32*swell),2+2*swell,color,1);
    }
  } else {
    for(const side of [-1,1]) {
      const span=r*(reducedFlash.matches ? .75:.27+.68*progress);
      linePath([[x,y-2],[x+side*span*.25,y-6],[x+side*span*.47,y-3],
        [x+side*span*.72,y-7],[x+side*span,y-4]],color,1.4);
    }
  }
  ctx.restore();
}

// The atlas holds one isolated silhouette per attack. The renderer moves its base,
// crown and debris continuously, independently of the frequency of room snapshots.
const riteImage=sceneSurface("assets/vfx/boss-rites/atlas.webp","low");
const riteCells={
  royal_surge:[0,157,128],royal_comet:[1,157,60],royal_fountains:[2,97,137],royal_bubbles:[3,139,137],
  mirasa_fan:[4,157,59],mirasa_fault:[5,153,137],mirasa_snipe:[6,157,47],mirasa_spikes:[7,100,137],
};
function drawRite(key,x,y,width,height,{angle=0,dir=1,pivotX=.5,pivotY=.5,alpha=1,stretch=false}={}) {
  if(key?.startsWith("golem_")){
    const stone=key==="golem_slam"||key==="golem_pillars";
    ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.rotate(angle);ctx.globalAlpha*=alpha;
    if(stone && stretch){
      const count=key==="golem_slam"?7:3,span=width/count;
      for(let i=0;i<count;i++){
        const left=span*i-width/2,tip=left+span*.5,h=height*(i%2?.8:1);
        poly([[left,0],[left+2,-h*.64],[tip,-h],[left+span-2,-h*.61],[left+span,0]],"#302643");
        poly([[left+2,-1],[left+4,-h*.6],[tip,-h+3],[tip,0]],"#968fb3");
        linePath([[tip-2,-h*.18],[tip+1,-h*.42],[tip-2,-h*.49],[tip,-h*.76]],"#7effeb",1.5);
      }
    }else{
      const r=Math.min(width,height)*.42;
      poly([[-r,0],[-r*.5,-r*.8],[r*.6,-r*.65],[r,0],[r*.4,r*.7],[-r*.6,r*.6]],"#332845");
      poly([[-r*.7,0],[0,-r*.69],[r*.82,0],[0,r*.6]],"#c49656");
      poly([[-r*.47,0],[0,-r*.52],[r*.54,0],[0,r*.45]],"#4ff6ea");
      glint(0,0,3,"#edffec");
    }
    ctx.restore();return true;
  }
  if(!riteImage.naturalWidth || !riteCells[key])return false;
  const [index,w,h]=riteCells[key],scale=Math.min(width/w,height/h);
  const dw=stretch ? width : w*scale,dh=stretch ? height : h*scale;
  ctx.save();
  ctx.translate(x,y);ctx.rotate(angle);ctx.scale(dir,1);ctx.globalAlpha*=alpha;
  ctx.drawImage(riteImage,index%4*160+Math.floor((160-w)/2),Math.floor(index/4)*140+Math.floor((140-h)/2),
    w,h,-dw*pivotX,-dh*pivotY,dw,dh);
  ctx.restore();
  return true;
}
function drawRiteBurst(w) {
  if(!w.art?.startsWith("golem_") && (!riteCells[w.art] || !riteImage.naturalWidth))return !!w.impact;
  const t=clamp(1-w.life/w.duration,0,1),soft=reducedFlash.matches;
  if(w.art==="golem_pillars"){drawCitadelBolt(w,t);return true;}
  const royal=w.art.startsWith("royal_"),light=royal?"#befffa":"#ffcb83",dark=royal?"#207489":"#8a304d";
  const x=w.x-cam,y=w.y;
  ctx.save();
  if(w.impact) {
    ctx.globalAlpha=(1-t)*(soft?.6:.95);
    const radius=4+16*t;
    ellipseLine(x,y,radius,radius*.78,light,1.2);
    drawRite(w.art,x,y,23*(1-t*.45),20*(1-t*.45));
    if(!soft)for(let i=0;i<6;i++){
      const angle=i*Math.PI/3+.3;
      glint(x+Math.cos(angle)*radius,y+Math.sin(angle)*radius,2*(1-t),light);
    }
  } else {
    const lift=1-Math.pow(1-Math.min(1,t/.22),3);
    const fade=Math.min(1,(1-t)/.65),height=w.height||20;
    ctx.globalAlpha=fade*(soft?.74:1);
    ellipseLine(x,y-2,w.r,3+2*lift,dark,3);
    ellipseLine(x,y-2,w.r,3+2*lift,light,1);
    // The glowing footprint is the damaging width. Taller spray and shards are ornamental.
    const tall=w.art==="royal_fountains" || w.art==="mirasa_spikes";
    drawRite(w.art,x,y+1,w.r*(1.7+.28*lift),height*(tall?3.1:2.35)*(.43+.57*lift)*(1-.16*t),
      {pivotY:1,stretch:true});
    if(!soft)for(let i=0;i<9;i++){
      const side=i%2?1:-1,u=i/9, age=Math.max(0,t-.08*u);
      const dx=side*w.r*(.12+.68*u+.18*age);
      const dy=height*(.35+1.15*(1-u))*Math.sin(Math.PI*Math.min(1,age*1.25));
      glint(x+dx,y-3-dy,1+(1-age)*1.3,light);
    }
  }
  ctx.restore();
  return true;
}
