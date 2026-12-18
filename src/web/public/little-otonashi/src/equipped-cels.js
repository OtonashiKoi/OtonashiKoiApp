// Each tile already contains the entire character, hands and weapon.
// Older character sets use the network cel order. The story set is remapped below.
const heldSheets = new Map();
let visibleSheet, visibleAppearance;
const heldTile = { width: 136, height: 104, footX: 58, footY: 93, density: 3, columns: 8 };
function practiceBow(){return roomId==="learnAttack" && hero.lesson===4;}
const equippedFamily = () => practiceBow() ? "bow" : catalog.items[hero.gear.weapon]?.weapon || "unarmed";
// Old peers can still transmit the former two-blade names.
function sheetName(family) {
  return family.replace(/-off$/, "");
}
// Costume keys track badge art even when an advancement quest is seasonally closed.
const outfitKeys = new Set([
  "swordsman","warrior","dwarf_warrior","rogue","mage","healer","archer","tactician","bard","barrier_mage","gambler",
  "holyblade_t2","berserker_t2","dwarflord_t2","shadowdancer_t2","elementalist_t2","spiritmaster_t2",
  "sniper_t2","sage_t2","minstrel_t2","sanctum_t2","dicegod_t2",
]);
const playerTemplate = () => entryCharacter.template;
const showBadgeOutfits = false;
function outfitFor(badge) {
  if (!showBadgeOutfits) return "adventurer";
  const key=typeof badge==="string" && /^job_([a-z0-9_]+)_v1$/.exec(badge)?.[1];
  return outfitKeys.has(key) ? key : "adventurer";
}
function actorPortrait(template = playerTemplate()) {
  const role = template === "female" || template === "otonashi" ? template : "male";
  const path = role === "otonashi" ? "assets/world/winter-portrait.png" :
    "assets/world/adventurers/" + role + "/face.png";
  return (role === "female" ? "assets/world/adventurers/female/story/face.png" : path) + "?v=" + actorArtVersion[role];
}
function actorIdle() {
  const role = playerTemplate();
  const path = role === "otonashi" ? "assets/world/winter-idle.png" :
    "assets/world/adventurers/" + role + "/" + outfitFor(hero.gear.job_eq) + "/idle.png";
  return (role === "female" ? "assets/world/adventurers/female/story/idle-" + equippedFamily() + ".png" : path) + "?v=" + actorArtVersion[role];
}
// Keep the same phase across walk/run transitions. A full run is 0.32 s at speed 155.
const femaleRunDistance = 155 * .32;
const femaleRunVersions = {
  "sword_1h": "3bd0a91fda89",
  "sword_2h": "9ec1dc5fbf80",
  "axe_1h": "164d4824b0ee",
  "axe_2h": "bb7a3047b997",
  "mace_1h": "79f4c87d912b",
  "mace_2h": "b4da9d2f285b",
  "dagger": "deea5d5a1bda",
  "unarmed": "add02b4e0756",
  "bow": "8a47a2e69096",
  "staff_1h": "5487bc928c79",
  "staff_2h": "1bb0cd958f3e",
  "dice": "d69f9738cbf4"
};
const femaleRunSheets = new Map();
function femaleRunSheet(name) {
  name = sheetName(name);
  if (!Object.hasOwn(femaleRunVersions, name)) name = "unarmed";
  if (!femaleRunSheets.has(name)) {
    const url = "assets/world/adventurers/female/story/run-" + name + ".webp?v=" + femaleRunVersions[name];
    femaleRunSheets.set(name, sceneSurface(url, "high"));
  }
  return femaleRunSheets.get(name);
}
function femaleRunDrawing() {
  return Math.floor(p.walk / stridePeriod * 8) & 7;
}
// Keep the four legal walk indices for older viewers. The existing run lean
// marks each main pose, with a slightly smaller lean for its in-between.
// Current clients show the full, already leaning drawing without extra rotation.
const runLean = .06, runBetweenLean = .05;
function drawPeerPose(actor, y) {
  if (actor.template === "female" && actor.cel >= 0 && actor.cel < 4 &&
      (actor.tilt === runLean || actor.tilt === runBetweenLean)) {
    const step = 2 * actor.cel + (actor.tilt === runBetweenLean ? 1 : 0);
    if (drawFemaleStride(femaleRunSheet(actor.sheet), actor.sheet, step, true)) return;
  }
  ctx.rotate(actor.tilt);
  drawHeldSprite(actor.sheet, actor.cel, true, actor.template || "male", actor.badge || "", false, y);
}
function heldSheet(name, template=playerTemplate(), badge=hero.gear.job_eq) {
  name = sheetName(name);
  const role = template === "female" ? "female" : "male";
  const url = template === "otonashi" ? "assets/world/held-" + name + "-hd.webp?v=" + heldSheetVersions[name] :
    "assets/world/adventurers/" + role + "/" + (role === "female" ? "story" : outfitFor(badge)) + "/" + name + ".webp?v=" + actorArtVersion[role];
  let sheet=heldSheets.get(url);
  if (!sheet) {
    sheet=sceneSurface(url,"high");
    if (role === "female") femaleRunSheet(name);
    // Avoid repeatedly requesting visible peers in a crowded room.
    for (const [key, item] of heldSheets) {
      if (heldSheets.size < 12) break;
      if (item !== visibleSheet && performance.now() - item.lastUse > 1500) heldSheets.delete(key);
    }
  } else heldSheets.delete(url);
  sheet.lastUse=performance.now();
  heldSheets.set(url,sheet);
  return sheet;
}
// The wire format remains 0–31. New local drawings have 8 walk cels,
// 4 resting cels, crouch, rising, landing, recoil, then 8 per attack.
const femaleRows = [0,2,4,6,8,12,13,14, 18,20,21,22,26,28,29,30,
                    34,36,37,38,42,44,45,46, 1,23,5,31,9,10,15,14];
// The eight source drawings stay in the atlas. Play four beats per loop.
const femaleBeatCount = 4;
function femaleWalkDrawing(walk) {
  const index = Math.floor(walk / stridePeriod * femaleBeatCount) % femaleBeatCount;
  return index * (8 / femaleBeatCount);
}
// Artwork numbers are 1-based. The idle bookends are outside the four attack beats.
const femaleAttackOrders = {
  'sword_1h-0':'2467', 'sword_1h-4':'2362',
  'sword_2h-0':'2462', 'sword_2h-4':'2672',
  'axe_1h-0':'3467', 'axe_1h-4':'3467',
  'axe_2h-0':'3467', 'axe_2h-4':'3567',
  'mace_1h-0':'4567', 'mace_1h-4':'3567',
  'mace_2h-0':'3467', 'mace_2h-4':'3567',
  'dagger-0':'3567', 'dagger-4':'3567',
  'unarmed-0':'3567', 'unarmed-4':'3567',
  'bow-0':'3567', 'bow-4':'3567',
  'bow-8':'3567', 'bow-12':'3567',
  'staff_1h-0':'2567', 'staff_1h-4':'2467',
  'staff_1h-8':'3467', 'staff_1h-12':'3567',
  'staff_2h-0':'2367', 'staff_2h-4':'4567',
  'staff_2h-8':'3567', 'staff_2h-12':'3567',
  'dice-0':'3467', 'dice-4':'3567',
  'dice-8':'3567', 'dice-12':'3467',
};
function femaleAttackBeat(seq, phase, release, duration, hold=false, timing=null) {
  const hit=seq.indexOf('6');
  if(phase < release-1e-9) return hit===1 || phase < (timing ? timing[0]/100 : release*.44) ? 0 : 1;
  const recovery=(1-release)*duration;
  const elapsed=(phase-release)*duration;
  const contact=Math.max(1/60, timing ? duration*timing[2]/100 : .35*recovery);
  if(elapsed < contact-1e-9 || hold) return hit;
  return hit===1 && elapsed < (timing ? .7*recovery : (recovery+contact)/2) ? 2 : 3;
}
function femaleAttackDrawing(motion, phase) {
  if (femaleBeatCount===8) return femaleTakeFrame(motion,phase);
  const seq=femaleAttackOrders[motion.family+'-'+motion.firstSocket] || '2467';
  const beat=femaleAttackBeat(seq,phase,motion.release,motion.duration,p.contactHold>time+1e-9,motion.timing);
  return Number(seq[beat])-1;
}
function femaleCel(wire, remote, attacking, name) {
  if (remote && wire >= 8 && wire <= 23) {
    const take=Math.floor((wire-8)/4);
    const seq=femaleAttackOrders[name+'-'+take*4];
    if(seq)return 16+take*8+Number(seq[(wire-8)%4])-1;
  }
  if (remote && wire !== 4) return femaleRows[wire] ?? 8;
  if (attacking) {
    const motion = p.attackMotion;
    const phase = 1 - p.at / motion.duration;
    return 16 + 2 * motion.firstSocket + femaleAttackDrawing(motion, phase);
  }
  if (wire === 4) {
    if (reducedFlash.matches) return 8;
    const t = time % 3.6;
    return t < 1.46 ? 8 : t < 1.84 ? (name === "sword_1h" ? 9 : 11) : t < 1.94 ? 10 : t < 2.1 ? 11 : 8;
  }
  if (!p.rope && walkCels.includes(wire)) return femaleWalkDrawing(p.walk);
  return femaleRows[wire] ?? 8;
}
function femaleTakeFrame(motion, phase) {
  const elapsed = (phase - motion.release) * motion.duration;
  if (elapsed < -1e-9) {
    const preparation = phase / motion.release;
    return preparation < .15 ? 0 : preparation < .44 ? 1 : preparation < .76 ? 2 : preparation < .9 ? 3 : 4;
  }
  if (elapsed < 1 / 60 - 1e-9 || p.contactHold > time + 1e-9) return 5;
  return phase < motion.release + .72 * (1-motion.release) ? 6 : 7;
}
const idleCels = [4, 28, 29, 4];
// Female walk packets use 0–3. Reserve 24 for a rope, keeping the equipped
// sheet in the packet. Quarter-unit world height also freezes a stationary grip.
const femaleRopeWire = 24;
const femaleRopeArt = imageAt("assets/world/adventurers/female/story/rope-climb.webp?v=81f8ed803f8b", "high");
function drawFemaleClimb(y) {
  return drawFemaleStrip(femaleRopeArt, Math.floor(-Math.round(y * 4) / 18) & 7);
}
// Source-pixel measurements for the female story sheets (408 × 312).
// The walks have longer shins and smaller heads than the idle drawings.
// Fit each loop to its own standing pose, keeping the same fit for both feet.
// [idle hairline, idle chin, walk hairline, walk chin, walk hem, idle hem,
//  walk width ratio, run head height, run width ratio]
const femaleStrideFit = {
  sword_1h: [91,157,92,152,221,228,1.08,63,1.03],
  sword_2h: [94,160,92,152,218,223,1.05,65,1.03],
  axe_1h:   [94,163,92,152,222,231,1.11,63,1.08],
  axe_2h:   [94,161,94,154,219,225,1.09,65,1.05],
  mace_1h:  [91,159,92,152,221,229,1.08,64,1.04],
  mace_2h:  [93,161,96,159,217,224,1.09,65,1.06],
  dagger:   [92,159,93,152,222,227,1.09,64,1.06],
  unarmed:  [94,161,93,152,221,229,1.10,66,1.04],
  bow:      [95,161,94,155,222,230,1.08,64,1.04],
  staff_1h: [93,159,92,152,220,229,1.09,65,1.03],
  staff_2h: [93,159,94,154,221,229,1.08,64,1.04],
  dice:     [92,163,94,155,223,230,1.11,66,1.07],
};
function drawFemaleStride(image, name, cel, run) {
  if (!image.naturalWidth) return false;
  const [hair, chin, walkHair, walkChin, walkHem, hem, walkWidth, runHead, runWidth] =
    femaleStrideFit[sheetName(name)] || femaleStrideFit.unarmed;
  const {width,height,footX,footY,density} = heldTile;
  const sw=width*density, sh=height*density, foot=footY*density;
  const unit=heroScale/density, sx=unit*(run ? runWidth : walkWidth);
  const srcChin=run ? 175 : walkChin, srcHem=run ? 224 : walkHem;
  // Allow the forward lean and flexed knees. Leave the entire run stride
  // below the hem alone, including the two airborne poses.
  const dstChin=run ? chin+9 : chin, dstHem=run ? srcHem : hem;
  // The swept-back hair and forward lean give the running silhouette
  // more mass than the standing pose at equal crown-to-chin height.
  const headFit=run ? .93 : 1;
  const headScale=headFit*(chin-hair)/(run ? runHead : walkChin-walkHair);
  // Share exact screen rows at the joins, even at fractional zoom.
  const {d,f}=ctx.getTransform();
  const aligned=y=>(Math.round(f+(y-foot)*unit*d)-f)/d;
  const top=(dstChin-srcChin*headScale-foot)*unit;
  const neck=aligned(dstChin), skirt=aligned(dstHem);
  const bottom=-(sh-foot)*skirt/(foot-srcHem);
  ctx.save();
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality="high";
  // The running neck is 16 source pixels ahead of the foot pivot.
  const band=(from,to,y,end,fit=1)=>{
    const left=(16*(1-fit)-footX*density*fit)*sx;
    ctx.drawImage(image,cel*sw,from,sw,to-from,left,y,sw*sx*fit,end-y);
  };
  band(0,srcChin,top,neck,headFit);
  let row=srcChin, edge=neck;
  if (run) {
    // Keep the ponytail intact through the collar. Blend the width back
    // across the shoulder, leaving the waist and stride at their own scale.
    const collar=srcChin+12, step=5;
    for (let i=0;i<4;i++) {
      const nextRow=collar+i*step;
      const next=aligned(dstChin+(dstHem-dstChin)*(nextRow-srcChin)/(srcHem-srcChin));
      band(row,nextRow,edge,next,headFit+(1-headFit)*i/4);
      row=nextRow;
      edge=next;
    }
  }
  band(row,srcHem,edge,skirt);
  band(srcHem,sh,skirt,bottom);
  ctx.restore();
  return true;
}
function drawFemaleStrip(strip, cel) {
  if (!strip.naturalWidth) return false;
  const {width, height, footX, footY, density} = heldTile;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(strip, cel * width * density, 0, width * density, height * density,
    -footX * heroScale, -footY * heroScale, width * heroScale, height * heroScale);
  ctx.restore();
  return true;
}
function drawHeldSprite(name,cel,remote=false,template=playerTemplate(),badge=hero.gear.job_eq, attacking=false, remoteY=0) {
  if (template === "female" && !attacking && (remote ? cel === femaleRopeWire : p.rope) &&
      drawFemaleClimb(remote ? remoteY : p.y)) return;
  if (template === "female" && !remote && !attacking && p.runPose && !p.rope &&
      walkCels.includes(cel) && drawFemaleStride(femaleRunSheet(name), name, femaleRunDrawing(), true)) return;
  const wanted=heldSheet(name,template,badge), appearance=template+"/"+outfitFor(badge);
  if (!remote && wanted.naturalWidth) {visibleSheet=wanted;visibleAppearance=appearance;}
  const image=wanted.naturalWidth ? wanted :
    !remote && visibleAppearance===appearance ? visibleSheet : heldSheet("unarmed",template,badge);
  if (!image.complete || !image.naturalWidth) return;
  if (template === "female") {
    cel = image === wanted ? femaleCel(cel,remote,attacking,name) : 8;
    if (cel >= 0 && cel < 8 && !attacking && drawFemaleStride(image,name,cel,false)) return;
    if (cel >= (image.naturalHeight / (heldTile.height * heldTile.density)) * heldTile.columns) cel = 8;
  } else if (cel === 4 && (remote || p.at <= 0) && !reducedFlash.matches) {
    cel = idleCels[Math.floor(time / .8) % idleCels.length];
  }
  if (attacking && !remote && image===wanted) drawAttackEcho(image,cel);
  drawEquippedTile(image,cel);
}
// One prior painted frame, using the same sheet, foot pivot and scale as the
// actor. Keep it local to this swing and outside the network pose packet.
function drawAttackEcho(image,cel) {
  const motion=p.attackMotion;
  if(!motion || !visualPreferences.echo || reducedFlash.matches || p.at<=0)return;
  const phase=1-p.at/motion.duration;
  const prev=motion.lastDraw;
  if(prev && (prev.dir!==p.dir || prev.image!==image || time-prev.time>.075 || phase<prev.phase)){
    motion.echo=null;
  } else if(prev && prev.cel!==cel && prev.phase<motion.release-1e-9 && phase>.07){
    motion.echo={...prev,start:time};
  }
  const echo=motion.echo;
  const life=Math.min(.09,motion.duration*.32);
  if(echo && time>=echo.start && time-echo.start<life && echo.cel!==cel){
    ctx.save();
    ctx.globalAlpha*=.14*(1-(time-echo.start)/life)**2;
    ctx.translate(Math.round((echo.x-p.x)*p.dir),Math.round(echo.y-p.y));
    drawEquippedTile(echo.image,echo.cel);
    ctx.restore();
  }
  motion.lastDraw={time,phase,image,cel,x:p.x,y:p.y,dir:p.dir};
}

function drawEquippedTile(image,cel) {
  const {width, height, footX, footY, columns, density} = heldTile;
  const sw = width * density, sh = height * density;
  const smoothing = ctx.imageSmoothingEnabled;
  const quality = ctx.imageSmoothingQuality;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, (cel % columns) * sw, Math.floor(cel / columns) * sh, sw, sh,
    -footX * heroScale, -footY * heroScale, width * heroScale, height * heroScale);
  ctx.imageSmoothingQuality = quality;
  ctx.imageSmoothingEnabled = smoothing;
}
const thrownDieArt = imageAt("assets/world/held-die-flying-hd.webp?v=" + heldSheetVersions["die-flying"]);




