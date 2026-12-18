// Files are content-addressed. The height is the median standing silhouette in atlas pixels.
const monsterMotionArt = {
  0: {file: "0-817b46ade5e5.webp", height: 100.0},
  2: {file: "2-2541a958bc2a.webp", height: 100.0},
  3: {file: "3-d1683bdd9d11.webp", height: 92.24},
  5: {file: "5-bb579ff12375.webp", height: 82.6},
  6: {file: "6-300b7b759328.webp", height: 96.01},
  7: {file: "7-f44fa5035f65.webp", height: 100.0},
  8: {file: "8-f9a68fbd7bd4.webp", height: 100.0},
  9: {file: "9-c2463470306b.webp", height: 100.0},
  10: {file: "10-dd2fb83b194b.webp", height: 100.0},
  11: {file: "11-d0795f6293af.webp", height: 100.0},
  12: {file: "12-cb5fef5c665e.webp", height: 92.82},
  13: {file: "13-1ff9863bd93b.webp", height: 100.0},
  14: {file: "14-264494dd2c7c.webp", height: 100.0},
  15: {file: "15-dab63a1095a5.webp", height: 100.0},
  16: {file: "16-0f71ede5fb9b.webp", height: 100.0},
  18: {file: "18-ee5d4c5a3a72.webp", height: 100.0},
  19: {file: "19-f72e3f5e26f1.webp", height: 100.0},
  20: {file: "20-242186849605.webp", height: 100.0},
  21: {file: "21-31a8e513205e.webp", height: 100.0},
  22: {file: "22-efbdc3914ec6.webp", height: 100.0},
  23: {file: "23-b830b7ff8a74.webp", height: 100.0},
  24: {file: "24-1788c15bc9e4.webp", height: 96.51},
  25: {file: "25-0032fcb5bd66.webp", height: 100.0},
  26: {file: "26-4587981b66c3.webp", height: 104.0},
  27: {file: "27-5d2c2e3062f0.webp", height: 78.0},
  28: {file: "28-3d20e0d136a6.webp", height: 106.0},
  29: {file: "29-7fcabd9f5055.webp", height: 114.0},
  30: {file: "30-c26519536f02.webp", height: 92.0},
  31: {file: "31-9b713b0e4180.webp", height: 95.0},
  32: {file: "32-b5c8851706d5.webp", height: 110.0},
  33: {file: "33-ed5f47a9e0a7.webp", height: 100.0},
};
const monsterCellWidth = 192, monsterCellHeight = 160, monsterFoot = 145;
const monsterSheets = new Map();
for (const [id, art] of Object.entries(monsterMotionArt)) {
  const sheet = imageAt("assets/world/motion/" + art.file);
  monsterSheets.set(Number(id), sheet);
  imagesByKey["motion-" + id] = sheet;
}
// Two four-frame reactions per row. The last set belongs to the fixed gate core.
const bdAtlas=imageAt("assets/world/motion/bd.webp?v=7b8c04a1a354");
imagesByKey.monsterBD=bdAtlas;
const bdSets=new Map([0,2,5,6,3,7,8,10,11,12,13,14,15,16,18,19,20,21,24,23,25,26,27,28,29,30,31,32,22,9,33].map((id,i)=>[id,i]));
function monsterBDPose(m) {
  if (!m || m.finale || m.hp<=0 || !bdAtlas.naturalWidth || !bdSets.has(m.type.id))return null;
  const preview=m.bdPreview?.until>time?m.bdPreview:null;
  const left=(preview?.until??m.bdUntil)-time;
  if (!(left>0))return null;
  const heavy=preview?.heavy??m.bdHeavy;
  const span=(heavy?heavyBD:lightBD).pose;
  if(heavy && m.vy && Math.abs(m.knockSpeed)===hammerThrow.speed && left>.13)
    return monsterBDFrame(m,true,preview?.dir||m.bdDir||m.dir,.10);
  let age=Math.max(0,span-left);
  const beat=m.impactBeat;
  if(beat && !preview?.lethal && Math.abs(time-beat.start-age)<.025){
    const pause=Math.min(span*.55,beat.hold);
    age=span*Math.max(0,age-pause)/(span-pause);
  }
  return monsterBDFrame(m,heavy,preview?.dir||m.bdDir||m.dir,
    preview?.lethal ? Math.min(time-preview.start,.085) : age,preview?.lethal);
}
// A lethal hit settles into the brace instead of returning to idle.
function monsterBDFrame(m,heavy,dir,age,finishing=false) {
  const frame=heavy ? (age<.05?0:age<.15?1:finishing||age<.21?2:3) : (age<.095?0:finishing?2:3);
  // Hold the painted feet at the actual support height, including a lethal hit.
  const lift=0;
  const cell=bdSets.get(m.type.id)*4+frame;
  return {sx:(cell%8)*monsterCellWidth,sy:Math.floor(cell/8)*monsterCellHeight,frame,lift,dir};
}
function monsterPose(m) {
  // Native contact-only species have two rows. Their four painted action
  // cels supply the windup and release when they evolve into a field lord.
  const castRow=m.lord && monsterSheets.get(m.type.id)?.naturalHeight<3*monsterCellHeight ? 1 : 2;
  if (m.cast) return [castRow, m.cast.left > m.cast.duration * .53 ? 0 : 1];
  if (m.releaseUntil > time) return [castRow, m.releaseUntil - time > .11 ? 2 : 3];
  return [0,walkFrame(m)];
}
function drawMonsterMotion(m, x, bd=monsterBDPose(m)) {
  if (bd) {
    const scale=m.h/monsterMotionArt[m.type.id].height;
    ctx.translate(x,Math.round(m.y)-bd.lift);
    ctx.scale(bd.dir*scale,scale);
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality="high";
    ctx.drawImage(typeof storyMonsterSheet==="function"?storyMonsterSheet(null):bdAtlas,
      bd.sx,bd.sy,monsterCellWidth,monsterCellHeight,-monsterCellWidth/2,-monsterFoot,monsterCellWidth,monsterCellHeight);
    return;
  }
  const held = m.poseHold > time + 1e-9 && m.frozenDrawing;
  const [row, frame] = held ? held.pose : monsterPose(m);
  const pose = held || m;
  const scale = m.h / monsterMotionArt[m.type.id].height;
  ctx.translate(x, Math.round(m.y));
  ctx.scale((held ? held.dir : m.dir) * scale, scale);
  if (pose.cast?.name) {
    const load=clamp(1-pose.cast.left/pose.cast.duration,0,1);
    if (m.type.id===royalSlimeId) {
      const squash=(pose.cast.kind==="shock"?.17:.08)*load;
      ctx.scale(1+squash,1-squash);
    } else ctx.rotate((pose.cast.kind==="arrow"?-.11:.12)*load);
  }
  if (row === 0 && pose.hurt > 0 && !m.bdUntil) ctx.rotate(-.16 * Math.min(1,pose.hurt / .18));
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality="high";
  const sheet=typeof storyMonsterSheet==="function"?storyMonsterSheet(m.type.id):monsterSheets.get(m.type.id);
  ctx.drawImage(sheet,
    frame * monsterCellWidth, row * monsterCellHeight, monsterCellWidth, monsterCellHeight,
    -monsterCellWidth / 2, -monsterFoot, monsterCellWidth, monsterCellHeight);
}
// Cache the opaque scanline spans of the contact cel. Facing, foot and scale match the renderer.
const monsterContactSpans = new Map();
function contactRows(id,frame=0,atlas=null) {
  const key=id*4+frame;
  let spans = monsterContactSpans.get(key);
  if (!spans) {
    // Reuse the full atlas readback during loading. Keep a single-cel
    // fallback for a standalone renderer without the story palette.
    let offset=frame*monsterCellWidth;
    if(!atlas){
      const scratch=document.createElement("canvas");
      scratch.width=monsterCellWidth;
      scratch.height=monsterCellHeight;
      const g=scratch.getContext("2d",{willReadFrequently:true});
      g.drawImage(monsterSheets.get(id),-offset,0);
      atlas=g.getImageData(0,0,scratch.width,scratch.height);
      offset=0;
    }
    const pixels=atlas.data;
    spans = [];
    for (let y = 0; y < monsterCellHeight; y++) {
      let start = -1;
      for (let x = 0; x <= monsterCellWidth; x++) {
        const solid = x < monsterCellWidth && pixels[(y * atlas.width + offset + x) * 4 + 3] >= 100;
        if (solid && start < 0) start = x;
        if (!solid && start >= 0) {
          spans.push([y - monsterFoot, start - monsterCellWidth / 2, x - monsterCellWidth / 2]);
          start = -1;
        }
      }
    }
    monsterContactSpans.set(key, spans);
  }
  return spans;
}
// The bright side of the incoming swing is the outer lip of the SAME opaque
// scanlines used at impact. Skip empty rows rather than outlining a rectangle.
const threatEdges=new Map();
function threatEdge(m){
  const id=m.type.id,scale=m.h/monsterMotionArt[id].height;
  const prior=threatEdges.get(id);
  if(prior?.scale===scale && prior.frame===walkFrame(m))return prior;
  const spans=contactRows(id,walkFrame(m));
  if(!spans.length)return null;
  const path=new Path2D();
  let right=0,prevY=-Infinity,prevX;
  for(let i=0;i<spans.length;i++){
    const y=spans[i][0];
    while(i+1<spans.length && spans[i+1][0]===y)i++;
    const x=spans[i][2],tip=x*scale;
    right=Math.max(right,tip);
    if(prevY!==y-1 || Math.abs(prevX-x)*scale>4)path.moveTo(tip,y*scale);
    else path.lineTo(tip,y*scale);
    path.lineTo(tip,(y+1)*scale);
    prevY=y;prevX=x;
  }
  const result={path,right,scale,frame:walkFrame(m)};
  threatEdges.set(id,result);return result;
}
function drawThreatEdge(m,x){
  // The read-only OBS scene has no local player to warn.
  if(typeof hero==="undefined")return;
  if(hero.downed || p.safe>0 || p.mapProtectionUntil>time || p.dodgeInvulnerableUntil>time ||
     m.cast || m.releaseUntil>time || m.stagger>time || m.knockTime>0 || m.stunFall ||
     enemyDisabled(m) || m.melee?.struck || (!m.melee && m.nextMelee>time))return;
  if(!monsterMotionArt[m.type.id] || !monsterSheets.get(m.type.id)?.naturalWidth)return;
  const delta=p.x-m.x,dir=m.melee?.dir || Math.sign(delta) || m.dir;
  const scale=m.h/monsterMotionArt[m.type.id].height;
  const gap=delta*dir-heroBodyRadius;
  if(gap>monsterCellWidth*.5*scale+28 || delta*dir < -heroBodyRadius ||
     p.y-heroBodyHeight>=m.y+5 || p.y<m.y-m.h-5)return;
  const edge=threatEdge(m);
  if(!edge || gap>edge.right+28)return;
  const hot=!!m.melee;
  ctx.save();ctx.translate(x,Math.round(m.y));ctx.scale(dir,1);
  ctx.globalAlpha=hot?1:clamp((edge.right+28-gap)/22,0,.83);
  ctx.lineJoin="round";
  ctx.lineWidth=hot?3:2;ctx.strokeStyle=hot?"#bc3821":"#964321";ctx.stroke(edge.path);
  ctx.lineWidth=hot?1.6:1;ctx.strokeStyle=hot?"#fff6af":"#ffc968";ctx.stroke(edge.path);
  ctx.restore();
}
// Choose an occupied pixel inside both colliders, nearest the player's leading
// edge. In shared play the server may have struck the previous player pose.
function bodyContactPoint(m,dir){
  const side=p.x-dir*heroBodyRadius,mid=p.y-heroBodyHeight*.5;
  if(!monsterMotionArt[m.type.id] || !monsterSheets.get(m.type.id)?.naturalWidth)return [side,mid];
  const scale=m.h/monsterMotionArt[m.type.id].height;
  const pad=bodyContactRange(m)-heroBodyRadius-m.bodyRadius;
  let best=Infinity,point=[side,mid];
  for(const [row,x0,x1] of contactRows(m.type.id,walkFrame(m))){
    const a=m.x+m.dir*x0*scale,b=m.x+m.dir*x1*scale;
    const left=Math.max(p.x-heroBodyRadius,Math.max(Math.min(a,b),m.x-m.bodyRadius)-pad);
    const right=Math.min(p.x+heroBodyRadius,Math.min(Math.max(a,b),m.x+m.bodyRadius)+pad);
    const top=Math.max(m.y+row*scale,p.y-heroBodyHeight,m.y-m.h*.88),bottom=Math.min(m.y+(row+1)*scale,p.y-1);
    if(left>=right || top>=bottom)continue;
    const x=clamp(side,left,right),y=(top+bottom)*.5;
    const score=Math.abs(x-side)+.3*Math.abs(y-mid);
    if(score<best){best=score;point=[x,y];}
  }
  return point;
}

function touchesContactCel(m, dir) {
  const id = m.type.id, spans = contactRows(id,walkFrame(m));
  const scale = m.h / monsterMotionArt[id].height;
  const ahead = (p.x - m.x) * dir;
  const reach=bodyContactRange(m);
  if (Math.abs(ahead)>=reach) return false;
  // Expand occupied scanlines horizontally after clipping to the torso.
  // Equivalently, test the original rows against a wider contact probe.
  const probe=reach-m.bodyRadius;
  const top = Math.max(p.y - heroBodyHeight - m.y,-m.h*.88) / scale, bottom = (p.y - 1 - m.y) / scale;
  const left = Math.max(-m.bodyRadius,ahead - probe) / scale, right = Math.min(m.bodyRadius,ahead + probe) / scale;
  return spans.some(([y, x0, x1]) => y + 1 > top && y < bottom && x1 > left && x0 < right);
}
