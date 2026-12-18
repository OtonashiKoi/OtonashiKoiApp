// World-space effects follow attack, cast and recovery clocks. Shapes stay inside the encounter.
function glint(x, y, size, color) {
  const tip = size * 0.22;
  poly(
    [
      [x, y - size],
      [x + tip, y - tip],
      [x + size * 0.7, y],
      [x + tip, y + tip],
      [x, y + size],
      [x - tip, y + tip],
      [x - size * 0.7, y],
      [x - tip, y - tip],
    ],
    color,
  );
}
function linePath(points, color, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function ellipseLine(x, y, rx, ry, color, width = 1) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function crescent(radius, angle, sweep, weight, color) {
  const edge = [],
    inner = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14,
      a = angle - (1 - t) * sweep;
    const r = radius - weight * Math.sin(Math.PI * t);
    edge.push([Math.cos(a) * radius, Math.sin(a) * radius * 0.83]);
    inner.unshift([Math.cos(a) * r, Math.sin(a) * r * 0.83]);
  }
  poly(edge.concat(inner), color);
}
function drawArrow(x, y, feather, pen = ctx) {
  pen.save();
  pen.translate(x, y);
  pen.fillStyle = "#dcb57e";
  pen.fillRect(-11, -1, 18, 2);
  pen.fillStyle = "#fff2d6";
  pen.beginPath();
  pen.moveTo(4, -3);
  pen.lineTo(11, 0);
  pen.lineTo(4, 3);
  pen.fill();
  pen.fillStyle = feather;
  pen.beginPath();
  for (const [px, py] of [[-5, 0], [-10, -3], [-14, -3], [-11, 0], [-14, 3], [-10, 3]])
    pen.lineTo(px, py);
  pen.fill();
  pen.restore();
}
function arrowInventoryIcon() {
  const icon = document.createElement("canvas");
  icon.width = icon.height = 40;
  const pen = icon.getContext("2d");
  pen.translate(22, 19);
  pen.rotate(-Math.PI / 4);
  pen.scale(1.6, 1.6);
  drawArrow(0, 0, "#36866f", pen);
  return icon.toDataURL();
}
catalog.items[arrowId].icon = arrowInventoryIcon();
// The point of the light sits at the outermost contact, including collision padding.
// All ornamentation trails inward. No permanent ruler or target overlay.
function drawReachLight(x,y,dir,palette,alpha,size=1) {
  if (alpha<=0) return;
  const [dark,mid,edge,white]=palette;
  const soft=reducedFlash.matches;
  ctx.save();
  ctx.translate(Math.round(x-cam),Math.round(y));
  ctx.scale(dir*size,size);
  ctx.globalAlpha*=alpha*(soft?.76:1);
  if(size<1){
    // Basic reach: dark rim for bright maps, light centre for dark backgrounds.
    // The leading pixel stays on the exact contact limit in both directions.
    poly([[-7,-10],[-2,-7],[0,-3],[0,3],[-2,7],[-7,10],[-4,4],[-4,-4]],dark);
    poly([[-5,-7],[-2,-5],[-1,-2],[-1,2],[-2,5],[-5,7],[-3,3],[-3,-3]],edge);
    poly([[-3,-5],[-1,0],[-3,5],[-3.6,1],[-7,0],[-3.6,-1]],white);
    ctx.restore();
    return;
  }
  // A slim crescent follows the outer edge without covering the weapon head.
  poly([[-5,-10],[-1,-6],[0,-2],[0,2],[-1,6],[-5,10],[-3,4],[-3,-4]],dark);
  poly([[-4,-8],[-1,-4],[0,0],[-1,4],[-4,8],[-2,3],[-2,-3]],edge);
  poly([[-2,-5],[0,0],[-2,5],[-3,1],[-7,0],[-3,-1]],white);
  ctx.restore();
}
function drawPlayerShot(d) {
  ctx.save();
  ctx.translate(Math.round(d.x - cam), Math.round(d.y));
  ctx.scale(d.dir, 1);
  const age = d.age;
  // A short tail connects the common projectile lane to this drawing's hand.
  if(age<.055 && Number.isFinite(d.handX)){
    ctx.save();
    ctx.globalAlpha*=1-age/.055;
    linePath([[(d.handX-d.x)*d.dir,d.handY-d.y],[0,0]],impactInks[impactStyle(d.weapon,false)][1],2);
    ctx.restore();
  }
  const [w,h] = shotHalfSize(d.weapon);
  ctx.save();
  ctx.scale(w,h);
  const glow = ctx.createRadialGradient(0,0,0,0,0,1);
  glow.addColorStop(0,"#fff9e4");
  glow.addColorStop(.58,impactInks[impactStyle(d.weapon,false)][1]);
  glow.addColorStop(1,"transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();
  if (d.weapon === "bow") {
    linePath(
      [
        [-28, 0],
        [-14, 0],
      ],
      "#a9e5d2a8",
      1,
    );
    drawArrow(0, 0, "#86c6b5");
  } else if (d.weapon === "dice") {
    for (let i = 1; i <= 3; i++)
      glint(-i * 5, Math.sin(age * 15 - i) * 3, 3 - i * 0.5, "#f7c97a");
    ctx.rotate(age * 12);
    if (thrownDieArt.complete && thrownDieArt.naturalWidth) ctx.drawImage(thrownDieArt, -5, -5, 10, 10);
    else glint(0, 0, 4, "#ffe0a1");
  } else {
    poly(
      [
        [-25, 3],
        [-13, -3],
        [-3, -5],
        [4, -2],
        [1, 3],
        [-8, 5],
      ],
      "#a87ee085",
    );
    glint(-12, Math.sin(age * 21) * 3, 3, "#d3b7ff");
    ctx.rotate(age * 6);
    ellipseLine(0, 0, 6, 3, "#d8acff", 1.3);
    glint(0, 0, 7, "#fff1ff");
  }
  ctx.restore();
}
// Five-pixel silhouettes keep simultaneous ailments legible at field scale.
const ailmentMarks = {
  freeze:          ["#99ecff", "10101/01110/11111/01110/10101"],
  blind:           ["#d6aeff", "00101/01110/10001/01110/10100"],
  bleed:           ["#ff726b", "00100/00100/01110/11111/01110"],
  burn:            ["#ff9854", "00010/01011/01111/11101/01110"],
  tear:            ["#ffba87", "00101/01010/10001/00010/00100"],
  stun:            ["#ffe478", "00100/11111/01110/01010/10001"],
  poison:          ["#8ee26d", "01110/11011/10101/01110/01010"],
  curse:           ["#d690fa", "10001/10101/01110/00100/01010"],
  weak:            ["#aabcef", "10001/01010/00100/01010/10001"],
  charm:           ["#ff98c8", "01010/11111/11111/01110/00100"],
  slow:            ["#98e9ad", "00100/10101/01110/00100/01010"],
  ambush:          ["#c9aeeb", "00111/00011/00110/01100/10000"],
  stagger:         ["#ffdc9a", "01000/00101/11110/00100/01010"],
  def_down:        ["#a4c8ff", "11111/10001/10011/01010/00100"],
  atk_down:        ["#ff9c85", "00011/00110/10100/01000/10100"],
  agi_down:        ["#b3eebd", "01110/01000/01000/01011/11111"],
  dodge_down:      ["#94dbeb", "11100/00110/00011/00110/11100"],
  hit_down:        ["#efbbff", "10101/01110/11011/01110/10101"],
  damage_taken_up: ["#ffda90", "00100/01110/11111/00100/00100"],
  final_damage_down: ["#ffa5a8", "00100/00100/11111/01110/00100"],
  force_crit_fail: ["#d4aeff", "11111/11001/10101/10011/11111"],
};
const timedCardAilments = ["blind", "weak", "charm", "slow", "stun"];
function activeAilments(actor) {
  const marks = timedCardAilments.filter(key => actor[key] > time);
  if (actor !== p && enemyFrozen(actor)) marks.push("freeze");
  if (actor.bleed?.left > 0) marks.push("bleed");
  if (actor.tear?.left > 0) marks.push("tear");
  if(actor.poison?.left)marks.push("poison");
  if(actor.curseUntil>time)marks.push("curse");
  if (actor.burn?.left > 0) marks.push("burn");
  if (actor.ambushUntil > time) marks.push("ambush");
  if (actor.stagger > time || (actor === p && actor.hitTime > 0)) marks.push("stagger");
  const effects = actor === p ? jobBuffs : actor.jobEffects;
  if (effects) for (const [key, effect] of effects)
    if (effect.until > time && Object.hasOwn(ailmentMarks, key) && !marks.includes(key))
      marks.push(key);
  return marks;
}
for (const mark of Object.values(ailmentMarks)) {
  const path = new Path2D();
  mark[1].split("/").forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel === "1") path.rect(x - 2.5, y - 2.5, 1, 1);
  }));
  mark[1] = path;
}
function drawBodyAilments(actor, x, feet, height) {
  const active = activeAilments(actor);
  if (!active.length) return;
  const phase = reducedFlash.matches ? 0 : time * 4;
  for (let i = 0; i < active.length; i++) {
    const key = active[i], [color, path] = ailmentMarks[key];
    const col = i % 4, row = Math.floor(i / 4);
    const cols = Math.min(4, active.length - row * 4);
    const px = (col - (cols - 1) / 2) * 8;
    const py = -height * .72 - row * 8 + Math.sin(phase + i) * 1.2;
    ctx.save();
    ctx.translate(Math.round(x + px), Math.round(feet + py));
    ctx.lineJoin = "round";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#352838";
    ctx.stroke(path);
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.restore();
    if (key === "bleed" || key === "tear") {
      const fall = reducedFlash.matches ? .5 : (time * 1.6 + i * .4) % 1;
      rect(x + (key === "bleed" ? -5 : 5), feet - height * .45 + fall * 9, 2, 3, color);
    } else if (key === "burn") {
      for (let j=0;j<4;j++) {
        const rise=reducedFlash.matches?.4:(time*1.8+j*.31)%1;
        const ex=x+(j-1.5)*4+Math.sin(phase+j), ey=feet-height*(.12+.42*rise);
        rect(ex-1,ey-2,3,4,"#b23b2f");
        rect(ex,ey-1,1,2,rise>.6?color:"#fff0a4");
      }
    } else if (key === "slow") {
      const root = feet - 2;
      linePath([[x-7,root],[x-4,root-5],[x,root],[x+4,root-4],[x+7,root-2]], color, 1.2);
    } else if (key === "stun") {
      for (const dir of [-1, 1])
        glint(x + dir * Math.cos(phase) * 8, feet - height + Math.sin(phase) * dir * 2, 2, color);
    }
  }
}
function drawRecoveryAura(actor, x, feet, height) {
  for (const [until, mana] of [[actor.healUntil, false], [actor.manaUntil, true]]) {
    if (!(until > time)) continue;
    const progress = 1 - (until - time) / .75;
    const color = mana ? "#93dcff" : "#b7ffa4";
    const rise = reducedFlash.matches ? .45 : progress;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - progress) * 3);
    for (let i = 0; i < 3; i++) {
      const dx = x + (mana ? 1 : -1) * (5 + (i % 2) * 6);
      const dy = feet - height * (.14 + i * .18 + rise * .27);
      if (mana) glint(dx, dy, 3, color);
      else {
        rect(dx-3,dy-1,6,2,"#4c995a"); rect(dx-1,dy-3,2,6,"#4c995a");
        rect(dx-2,dy-1,5,2,color); rect(dx,dy-3,1,6,color);
      }
    }
    ctx.restore();
  }
}
function impactStyle(weapon, closeAttack) {
  if (!closeAttack && shotRanges[weapon]) {
    if (weapon === "bow") return "pierce";
    return weapon === "dice" ? "die" : "magic";
  }
  if (weapon.startsWith("sword") || weapon === "dagger") return "cut";
  return "crush";
}
const impactInks = {
  cut: ["#276c78", "#9cffee"], crush: ["#935026", "#ffca74"],
  pierce: ["#30664f", "#b7ffd0"], magic: ["#663c85", "#dfb5ff"],
  die: ["#385e9f", "#9edbff"],
};
function shotContact(d, left, top, right, bottom) {
  return {
    point: [clamp(d.x,left,right), clamp(d.y,top,bottom)],
    dir: d.dir, angle: Math.atan2(d.vy, Math.abs(d.vx)),
  };
}
function weaponImpact(weapon, closeAttack, contact) {
  impact(...contact.point, "monster", contact.dir, 0, { ...contact, style:impactStyle(weapon,closeAttack) });
}
// The solver expands each side of the target by radius. Its exact attacking
// footprint is therefore a segment swept by an axis-aligned square.
const swingTrail = [];
const trailLifetime = .21;
function swingBoxPath(a, b, radius) {
  if (a[0] > b[0]) [a,b] = [b,a];
  const [ax,ay] = a, [bx,by] = b, r = radius;
  const path = new Path2D();
  path.moveTo(ax-r, ay-r);
  if (ay <= by) {
    path.lineTo(ax+r, ay-r);
    path.lineTo(bx+r, by-r);
    path.lineTo(bx+r, by+r);
    path.lineTo(bx-r, by+r);
  } else {
    path.lineTo(bx-r, by-r);
    path.lineTo(bx+r, by-r);
    path.lineTo(bx+r, by+r);
    path.lineTo(ax+r, ay+r);
  }
  path.lineTo(ax-r, ay+r);
  path.closePath();
  return path;
}
function recordSwingSample(a, b, radius, fillOnly = false) {
  // Both takes share one outer contact. Basic attacks only need that point,
  // so skip building a full collision mask for every sample of the swing.
  if (p.attackMotion?.basic) {
    const cue = swingTrail[0] ??= {
      basic: true, dir: p.dir, family: p.attackWeapon, until: time + .19,
    };
    cue.limit = leadingPoint(a, b, cue.dir, radius, cue.limit);
    return;
  }
  const last = swingTrail.at(-1);
  if (last && last.a[0] === a[0] && last.a[1] === a[1] &&
      last.b[0] === b[0] && last.b[1] === b[1] && last.radius === radius) {
    last.until = time + trailLifetime;
    return;
  }
  const sample={a,b,radius,until:time+trailLifetime};
  const first=swingTrail[0] || sample;
  if(!last){
    first.area=new Path2D();
    first.dir=p.dir;
    first.family=p.attackWeapon;
  }
  first.area.addPath(swingBoxPath(a,b,radius));
  first.limit=leadingPoint(a,b,first.dir,radius,first.limit);
  // The second footprint contributes to the glow and reach marker only.
  // Joining the tip paths would draw a stray line across the character.
  if (!fillOnly) swingTrail.push(sample);
}
// A thrust can be longest mid-swing, and either end of a bow can lead.
function leadingPoint(a,b,dir,radius,prior) {
  const point=dir*a[0]>dir*b[0]?a:b;
  const x=point[0]+dir*radius;
  return !prior || dir*(x-prior[0])>0 ? [x,point[1]] : prior;
}
function drawSwingTrail() {
  while (swingTrail.length && swingTrail[0].until <= time) swingTrail.shift();
  if (!swingTrail.length) return;
  const last = swingTrail.at(-1);
  const first=swingTrail[0];
  const {area,limit,dir,family}=first;
  if (first.basic) {
    const opacity = clamp((first.until - time) / .1, 0, 1);
    drawReachLight(limit[0], limit[1], dir, weaponInks[family], opacity, .86);
    return;
  }
  const [dark,mid,edge,white]=weaponInks[family];
  const cut=family==="dagger" || family.startsWith("sword") || family.startsWith("axe");
  const fade=clamp((last.until-time)/.14,0,1);
  // The mask is exactly the union of collision samples. Paint the moving edge and tip inside it.
  ctx.save();
  ctx.translate(-cam,0);
  ctx.clip(area);
  ctx.globalAlpha *= fade * (reducedFlash.matches ? .68 : 1);
  const [ax,ay] = last.a, [bx,by] = last.b;
  const sheen=ctx.createLinearGradient(limit[0]-dir*27,0,limit[0],0);
  sheen.addColorStop(0,mid+"4a");
  sheen.addColorStop(.53,mid+"ae");
  sheen.addColorStop(.88,edge+"ed");
  sheen.addColorStop(1,white);
  ctx.fillStyle=sheen;
  ctx.fill(area);
  if (Math.hypot(bx-first.b[0], by-first.b[1]) > .01) {
    const edgeLight = ctx.createLinearGradient(...first.b, bx, by);
    edgeLight.addColorStop(0, "transparent");
    edgeLight.addColorStop(.55, edge);
    edgeLight.addColorStop(1, white);
    // Two tapered streaks suggest the direction even when a whole swing fits in one render.
    for (const fraction of [1, .74]) {
      const streak = new Path2D();
      for (const [index, sample] of swingTrail.entries()) {
        const x = sample.a[0] + (sample.b[0]-sample.a[0])*fraction;
        const y = sample.a[1] + (sample.b[1]-sample.a[1])*fraction;
        if (index === 0) streak.moveTo(x,y);
        else streak.lineTo(x,y);
      }
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if(fraction===1){
        ctx.lineWidth=4;
        ctx.strokeStyle=dark+"cd";
        ctx.stroke(streak);
      }
      ctx.lineWidth = fraction === 1 ? 2.3 : .9;
      ctx.strokeStyle = edgeLight;
      ctx.stroke(streak);
    }
  }
  linePath([last.a,last.b],dark,cut?3:4);
  linePath([last.a,last.b],white,cut?1.4:2);
  ctx.restore();
  drawReachLight(limit[0],limit[1],dir,weaponInks[family],fade);
}
// Keep the contact at the blade. When bodies overlap, fan the sparks to
// separate points inside each body, all on the original impact frame.
function placeContactSpark(contact) {
  const m = contact.target, [x,y] = contact.point;
  const nearby = strikes.filter(hit => hit.start === time && hit.contact?.target &&
    hit.contact.target !== m && Math.abs(hit.x - x) < 30 && Math.abs(hit.y - y) < 30);
  contact.sparkX = contact.sparkY = 0;
  if (!nearby.length) return;
  let best = 0;
  for (const dx of [0, -9, 9, -16, 16]) {
    for (const dy of [0, -8, 8, -16, 16]) {
      const sx = clamp(x + dx, m.x - m.bodyRadius, m.x + m.bodyRadius);
      const sy = clamp(y + dy, m.y - m.h * .88, m.y - 1);
      const gap = Math.min(...nearby.map(hit => Math.hypot(
        sx - hit.x - hit.contact.sparkX, sy - hit.y - hit.contact.sparkY)));
      if (gap <= best) continue;
      best = gap;
      contact.sparkX = sx - x;
      contact.sparkY = sy - y;
      if (gap >= 9) return;
    }
  }
}
// Personal feedback uses the local contact clock. Never advance room state here.
const contactGrains = {
  dagger:3,unarmed:4,sword_1h:5,sword_2h:8,axe_1h:6,axe_2h:9,
  mace_1h:7,mace_2h:10,bow:3,staff_1h:5,staff_2h:8,dice:4,
};
let impactPulse=null, grainWindow=-Infinity, grainsLeft=0;
function hammerCrashFx(m,dir){
  const x=m.x-dir*m.bodyRadius*.65,y=m.y-m.h*.53;
  if(!Number.isFinite(x+y))return;
  weaponArt("mace_1h","hit",x,y,dir,.18);
  if(!reducedFlash.matches && visualPreferences.sparks)spark(x,y,"#ffd887",6);
}
// Authored in screen pixels. Hold both extremes across a 30 Hz paint.
function hitKick(age){
  return age<0 || age>=.19?0:age<.04?3:age<.083?-3:age<.121?2:age<.157?-1:1;
}
function beginContactFeedback(m,strike,critical,damage,hold) {
  if(!(damage>0) || m.practiceBell && !strike.role)return;
  const family=strike.weapon.replace(/_bash$/,"");
  const closing=strike.chain===3;
  const early=strike.chain && !closing;
  const weight=contactGrains[family]||4;
  if(time-grainWindow>=.06 || time<grainWindow){grainWindow=time;grainsLeft=24;}
  if(visualPreferences.sparks && (!strike.role || strike.gale) && !reducedFlash.matches) {
    strike.grains=Math.min(grainsLeft,weight+(critical?2:0)+(closing?3:0));
    grainsLeft-=strike.grains;
  }
  const vertical=family.startsWith("mace")||family.startsWith("axe");
  if(!m.impactBeat || time-m.impactBeat.start>=.08 || time<m.impactBeat.start){
    // Keep recoil on the struck sprite, even when its BD animation replaces
    // the ordinary reaction. Do not displace its hitbox, name or health bar.
    const size=critical||closing?4:early?2:3;
    m.impactBeat={start:time,x:m.x,hold:hold??0,flash:critical?.095:.065,
      kick:impactShake && !reducedFlash.matches ? size*(vertical?1:strike.dir||1) : 0,vertical};
  }
  // Primary skills can replace held basic attacks. Only a secondary/weapon
  // finisher moves the camera. A group hit produces a single pulse.
  if(strike.role!=="attack2" || strike.localImpactOnly || !impactShake || reducedFlash.matches)return;
  if(impactPulse?.room===room && time>=impactPulse.start && time-impactPulse.start<.19)return;
  impactPulse={room,start:time,dir:strike.dir||1,vertical};
}
function shiftHitSprite(beat) {
  if(!beat?.kick || !impactShake || reducedFlash.matches)return;
  const age=time-beat.start;
  if(age<0 || age>=.105)return;
  const dx=beat.kick*(age<.035?1:age<.07?-.65:.3);
  const shift=Math.round(dx*view.scale/view.cssScale)/view.scale;
  ctx.translate(beat.vertical?0:shift,beat.vertical?shift:0);
}
function cameraKick() {
  const pulse=impactPulse;
  if(!pulse || pulse.room!==room || reducedFlash.matches || !impactShake)return 0;
  return hitKick(time-pulse.start)*(pulse.vertical?1:pulse.dir);
}
function monsterDrawX(m) {
  const beat=m.impactBeat;
  if(!beat || reducedFlash.matches || m.type.id===33)return m.x;
  const age=time-beat.start;
  if(age<0 || age>=beat.hold+.065)return m.x;
  return m.x+clamp(beat.x-m.x,-10,10)*clamp(1-(age-beat.hold)/.065,0,1);
}
function drawContactGrains(hit,shade,light) {
  const {grains,sparkX=0,sparkY=0}=hit.contact;
  const t=(time-hit.start)/.155;
  if(!visualPreferences.sparks || !grains || t>=1 || reducedFlash.matches)return;
  ctx.save();
  ctx.translate(sparkX*hit.dir,sparkY);
  ctx.globalAlpha*=1-t*t;
  for(let i=0;i<grains;i++){
    const angle=(i*2.39996+.4)%(2*Math.PI);
    const d=3+(6+i%4*2)*(1-(1-t)**3);
    const dx=Math.cos(angle)+.36,dy=Math.sin(angle);
    const x=dx*d,y=dy*d+6*t*t;
    const length=(1-t)*(2+i%3);
    linePath([[x-dx*length,y-dy*length],[x,y]],i%3?light:shade,1.25);
  }
  ctx.restore();
}
function drawWeaponImpact(hit, progress) {
  if(hit.contact.phantom){
    const {sparkX,sparkY,phantom}=hit.contact;
    ctx.translate(sparkX*hit.dir,sparkY);
    return drawPhantomContact(phantom, time-hit.start);
  }
  const {style,angle} = hit.contact;
  const critical = hit.kind === "critical";
  const [shade,light] = critical ? ["#aa572b","#ffdb78"] : impactInks[style];
  if(hit.contact.gale){
    const {gale,sparkX=0,sparkY=0}=hit.contact;
    const finish=gale===3;
    const color=finish?"#ffda76":"#8effe0";
    if(hit.contact.grains)drawContactGrains(hit,"#276f77",color);
    const fade=Math.max(0,1-progress*(finish?1.4:2.3));
    ctx.globalAlpha*=fade;
    ctx.translate(sparkX*hit.dir,sparkY);
    ctx.rotate(gale===2?-.54:finish?0:.54);
    const r=(finish?10:6)*(.45+.55*fade)*(reducedFlash.matches?.65:1);
    glint(0,0,r+1,"#286272");glint(0,0,r,color);glint(0,0,r*.65,"#fffdf0");
    return;
  }
  if(hit.contact.grains)drawContactGrains(hit,shade,light);
  if (!hit.contact.role && (hit.contact.motion?.basic || hit.contact.projectile || !hit.contact.target)) {
    const {sparkX = 0, sparkY = 0} = hit.contact;
    const fade = Math.max(0, 1 - progress * 2);
    if (!fade) return;
    const size = (critical ? 5 : 3.5) * (reducedFlash.matches ? .8 : .7 + .3 * fade);
    ctx.globalAlpha *= fade;
    ctx.translate(sparkX * hit.dir, sparkY);
    glint(0, 0, size + 1, shade);
    glint(0, 0, size, light);
    glint(0, 0, size * .55, "#fff8e7");
    return;
  }
  const t = reducedFlash.matches ? .24 : progress;
  const weapon=hit.contact.weapon;
  const heavy=weapon?.endsWith("_2h");
  const size = (critical ? 1.22 : 1) * (heavy ? 1.13 : weapon==="dagger" ? .87 : 1);
  const {sparkX = 0, sparkY = 0} = hit.contact;
  if (sparkX || sparkY) {
    linePath([[0,0],[sparkX * hit.dir,sparkY]],light,1);
    ctx.translate(sparkX * hit.dir,sparkY);
  }
  ctx.scale(size,size);
  if (!reducedFlash.matches) {
    // Send debris along the blow, then let it fall relative to the world.
    const burst=1-(1-t)**3, gravity=(style==="crush"?14:8)*t*t;
    const count=critical?7:4;
    for(let i=0;i<count;i++){
      const a=angle+(i/(count-1)-.5)*(style==="pierce"?.9:2.45);
      const dx=Math.cos(a),dy=Math.sin(a),distance=(13+(i%3)*4)*burst;
      const x=dx*distance, y=dy*distance+gravity, tail=(1-t)*5;
      linePath([[x-dx*tail,y-dy*tail],[x,y]],shade,2);
      linePath([[x-dx*tail*.75,y-dy*tail*.75],[x,y]],light,1);
      if(critical || style==="magic") glint(x,y,2-t,"#fff8e7");
    }
  }
  if(weapon?.startsWith("mace")){
    // Twin compression rings; the second wave starts after the hammer lands.
    if(t>.13)ellipseLine(0,5,9+14*t,2+3*t,light,1.4);
  }else if(weapon?.startsWith("axe")){
    const r=7+9*t;
    crescent(r+1,-1.37+t*.63,2.05,3.5,shade);
    crescent(r,-1.37+t*.63,2.05,2,light);
  }
  ctx.rotate(angle);
  if(weapon==="dagger"){
    const tip=19+6*t;
    poly([[-12,0],[0,-2],[tip,0],[0,2]],shade);
    linePath([[-8,0],[tip-3,0]],light,1.2);
  }
  // A dark silhouette under the bright core keeps contacts readable on snow and grass.
  if (style === "cut" || style === "pierce") {
    const reach = (style === "cut" ? 17 : 12) * (1-.5*t);
    if (style === "cut") ctx.rotate(-.55);
    poly([[-reach,1],[-3,-2],[0,-5],[2,-2],[reach,-1],[3,2],[0,5],[-2,2]],shade);
    poly([[-reach+2,1],[0,-2],[reach-1,-1],[1,2]],light);
    for (const side of [-1,1]) {
      const x=3+t*9,y=side*(4+t*7);
      linePath([[x,y],[x+4,y+side*2]],light,2);
    }
  } else if (style === "crush") {
    const r=5+t*11;
    ellipseLine(0,0,r,r*.78,shade,3);
    ellipseLine(0,0,r,r*.78,light,1.4);
    for (const [dx,dy] of [[1,-.5],[.7,.8],[-.6,-.85]]) {
      const x=dx*(r+3),y=dy*(r+3);
      poly([[x-2,y],[x+dx*4,y+dy*4],[x+2,y+2]],light);
    }
  } else {
    for (let i=0;i<4;i++) {
      const a=i*Math.PI/2+.35+t*.5, r=5+t*11;
      const x=Math.cos(a)*r,y=Math.sin(a)*r;
      if (style === "magic") glint(x,y,4-2*t,light);
      else {
        rect(x-2,y-2,5,5,shade); rect(x-1,y-1,3,3,light); rect(x,y,1,1,"#fff8e7");
      }
    }
  }
  const core=(critical ? 11 : 8)*(1-.7*t);
  glint(0,0,core+1,shade); glint(0,0,core,light); glint(0,0,core*.52,"#fff8e7");
}
function drawStrikes() {
  for (const hit of strikes) {
    if(hit.kind==="fall")continue;
    const t = (time - hit.start) / 0.28;
    if (t < 0 || t > 1) continue;
    const big = hit.kind === "critical",
      hurt = hit.kind === "player";
    ctx.save();
    const contact = hit.contact;
    const dx = contact?.target ? monsterDrawX(contact.target) - contact.originX : 0;
    const dy = contact?.target ? contact.target.y - contact.originY : 0;
    if(!Number.isFinite(hit.x-cam+dx) || !Number.isFinite(hit.y+dy)){ctx.restore();continue;}
    ctx.translate(Math.round(hit.x - cam + dx), Math.round(hit.y + dy));
    ctx.scale(hit.dir, 1);
    ctx.globalAlpha = 1 - t * t;
    if (hit.contact) {
      drawWeaponImpact(hit, t);
    } else if(hit.kind==="body"){
      const v=reducedFlash.matches?.32:t;
      const r=8*(1-v);
      for(const side of [-1,1]){
        const x=3+10*v, y=side*(2+8*v);
        linePath([[1,0],[x,y],[x+3,y+side]],"#b63527",2.4);
        linePath([[1,0],[x,y]],"#ffbd77",1);
      }
      glint(0,0,r+2,"#a62e21");glint(0,0,r+1,"#ff963e");glint(0,0,r*.65,"#ffffd9");
    } else if (hit.kind === "heal") {
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 7,
          y = 7 - t * 14 + (i % 2) * 4;
        rect(x - 2, y, 5, 1.5, "#a1f3ab");
        rect(x, y - 2, 1.5, 5, "#d6ffcf");
      }
    } else if (hit.kind === "thunder") {
      linePath(
        [
          [-6, -23],
          [3, -13],
          [-2, -10],
          [5, -4],
          [0, 3],
        ],
        "#a7eaff",
        3,
      );
      glint(0, 2, 7 * (1 - t), "#fffbd9");
    } else if (hit.kind === "guard") {
      ctx.translate(7, 0);
      poly(
        [
          [0, -10],
          [7, -7],
          [6, 1],
          [0, 9],
          [-5, 3],
          [-6, -6],
        ],
        "#498dabb3",
      );
      linePath(
        [
          [0, -10],
          [7, -7],
          [6, 1],
          [0, 9],
          [-5, 3],
          [-6, -6],
          [0, -10],
        ],
        "#caefff",
        1.4,
      );
    } else if (hit.kind === "evade") {
      for (let i = 0; i < 3; i++)
        linePath(
          [
            [-14 - t * 6, i * 5 - 5],
            [-5, i * 5 - 6],
            [3 - i, i * 5 - 8],
          ],
          "#c6f1de",
          1.4,
        );
    } else {
      const ink = big ? "#ffd36f" : hurt ? "#ff9b99" : "#aff7e3",
        r = big ? 22 : 14;
      if (t < 0.7) {
        ctx.save();
        ctx.rotate(-0.48);
        glint(0, 0, r * (1 - t), ink);
        glint(0, 0, r * 0.55 * (1 - t), "#fff9e3");
        ctx.restore();
      }
      for (let i = 0; i < (big ? 7 : 4); i++) {
        const a = -2.5 + i * (big ? 0.83 : 1.5),
          d = (0.3 + t) * r;
        const x = Math.cos(a) * d,
          y = Math.sin(a) * d + t * t * 6;
        linePath(
          [
            [x, y],
            [x + Math.cos(a) * 4 * (1 - t), y + Math.sin(a) * 4 * (1 - t)],
          ],
          ink,
          1.6,
        );
      }
      if (big) crescent(9 + 16 * t, 0.8 + t, 3.6, 2.5, "#ffd692");
    }
    ctx.restore();
  }
}
function drawHostiles(groundAlreadyDrawn=false) {
  for (const m of mobs) {
    const c = m.cast;
    if (!c || m.hp <= 0) continue;
    const progress = clamp(1-c.left/c.duration, 0, 1);
    if(m.lord){paintHuntCast(m,c,progress);continue;}
    if(m.type.id===33){drawCitadelCast(m,c,progress);continue;}
    const royal = m.type.id === royalSlimeId;
    ctx.save();
    drawBossCharge(m,c,progress);
    if (c.kind === "shock") for (const x of shockCenters(c)) {
      floorWarning(x-cam,c.y,c.radius,progress,c.left<=castLockTime,royal,c.height);
      drawBossFloorCue(m,c,x-cam,progress);
    }
    else drawRangedCharge(m, c, progress);
    ctx.restore();
    const label = c.name || (royal ? (c.kind === "shock" ? "王冠震地" : "追星水彈") :
      { arrow:"蓄力箭", spell:"魔法彈", fan:"散射", shock:"震地" }[c.kind]);
    const key=enemyTechniqueKey(c.kind,m.type.id);
    const icon=techniqueFrame(key,6);
    ctx.drawImage(icon,9,6,70,57,Math.round(m.x-cam-label.length*4-14),Math.round(m.y-m.h-31),15,13);
    caption(label,m.x-cam,m.y-m.h-19,royal?"#c4faff":"#ffe2ad",8);
  }
  for (const shot of hostileShots) shot.huntArt?paintHuntShot(shot):drawEnemyMissile(shot);
  for (const wave of groundFlashes) if (!groundAlreadyDrawn || !wave.art || wave.impact) {
    if(wave.huntArt)paintHuntBurst(wave);else drawGroundBurst(wave);
  }
}
const activeCastSeals = [];
// Movement art stays on the route already traveled, in world coordinates.
// A backward step has the opposite travel direction from the character's gaze.
function startTravelWake(key,x,y,dir,seconds,peerKey) {
  const fx={key,dir,start:time,seconds,peerKey,path:[[x,y-heroBodyHeight*.5]]};
  activeCastSeals.push(fx);
  return fx;
}
function sampleTravelWake(fx,x,y) {
  const [lastX,lastY]=fx.path.at(-1);
  const center=y-heroBodyHeight*.5;
  if ((x-lastX)*fx.dir<0 || Math.hypot(x-lastX,center-lastY)<1) return;
  fx.path.push([x,center]);
}
function drawTravelWakes() {
  for (const fx of activeCastSeals) {
    if (!fx.path) continue;
    const peer=fx.peerKey!=null ? peers.get(fx.peerKey) : null;
    if (fx.peerKey!=null && !peer) continue;
    const actor=peer ? peerPosition(peer,performance.now()) : p;
    const elapsed=time-fx.start;
    if (peer && elapsed<fx.seconds) sampleTravelWake(fx,actor.x,actor.y);
    paintTravelWake(fx,actor.x,elapsed);
  }
}
function paintTravelWake(fx,actorX,elapsed) {
  const {key,dir,path}=fx;
  const t=elapsed/(fx.seconds+.19);
  if (t>=1 || t<0) return;
  // Clip to the last legal position AND current sprite when reversing or against a wall.
  const [lastX,lastY]=path.at(-1), [ox,oy]=path[0];
  const front=Math.round((dir>0?Math.min:Math.max)(actorX,lastX)-cam)-dir*4;
  const span=(lastX-ox)*dir, soft=reducedFlash.matches;
  const alpha=(soft ? .5 : .95)*Math.min(1,(1-t)*2.4);
  const [,palette]=skillArt[key], [shade,ink,light,white]=skillInks[palette];
  const blink=key==="mage_blink" || key==="barrier_mage_gate";
  ctx.save();
  ctx.beginPath();
  ctx.rect(front,0,-dir*view.width,view.height);
  ctx.clip();
  if (!soft && span>7) {
    // Resample by distance, including the one-step displacement of a blink.
    const rim=[], spine=[], underside=[], filament=[];
    let j=1;
    for(let i=0;i<=20;i++){
      const u=i/20, x=ox+dir*span*u;
      while(j<path.length-1 && (path[j][0]-x)*dir<0) j++;
      const [a,b]=path[j-1], [c,d]=path[j];
      const y=b+(d-b)*(x-a)/(c-a||1);
      const bend=Math.sin(u*5-t*5)*Math.sin(Math.PI*u)*(blink?1:4);
      const px=Math.round(x-cam), py=Math.round(y+bend);
      const width=Math.round((blink?3:6)*u*(1-.4*t));
      spine.push([px,py]);
      rim.push([px,py-width]);
      underside.push([px,py+width]);
      filament.push([px,Math.round(y-bend-4*u)]);
      if(i%4===1) {
        ctx.globalAlpha=alpha*(1-u*.4);
        glint(px,py+(i%8===1?1:-1)*(4+7*t),i%8===1?3:2,white);
      }
    }
    ctx.globalAlpha=alpha*.56;
    poly([...rim,...underside.reverse()],ink);
    ctx.globalAlpha=alpha*.86;
    linePath(spine,shade,3);
    linePath(spine,light,1);
    linePath(filament,white,1);
  }
  // Keep the sigil behind the shoulder. Blinks leave their portal at departure.
  ctx.globalAlpha=alpha;
  const frame=soft ? 1 : Math.min(3,Math.floor(t*4)), size=blink ? 42 : 37;
  const x=blink ? ox-dir*6 : lastX-dir*19;
  drawSpellCel(key,frame,x-cam,blink?oy:lastY,size,size,{dir});
  ctx.restore();
}
function startCastSeal(sk, mob) {
  activeCastSeals.push({key:sk.key, actor:mob || p, dir:p.dir, start:time,
    origin:mob ? [p.x,p.y-heroBodyHeight*.52] : null});
}
function drawCastSeals() {
  drawFieldTechniques();
  for (let i=activeCastSeals.length-1;i>=0;i--) {
    const fx=activeCastSeals[i], t=(time-fx.start)/.62;
    if(t>=1){activeCastSeals.splice(i,1);continue;}
    if (fx.path) continue;
    const actor=fx.actor, height=actor===p?heroBodyHeight:actor.h;
    if (drawSpellAura(fx,t,height)) continue;
    const frame=reducedFlash.matches?6:Math.min(15,Math.floor(t*16));
    if (!reducedFlash.matches) drawTechniqueWake(fx, t, height);
    ctx.save();ctx.translate(Math.round(actor.x-cam),Math.round(actor.y-height*.55));
    ctx.scale(fx.dir,1);ctx.globalAlpha=Math.min(1,(1-t)*3.5)*(reducedFlash.matches ? .75 : 1);
    ctx.drawImage(techniqueFrame(fx.key,frame),-44,-38);ctx.restore();
  }
}
