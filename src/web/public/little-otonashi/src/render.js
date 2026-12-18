let debugContactMasks = false;
const earth = {
  grove: [
    ["#aadd84", "#6da45c", "#686145", "#494343"],
    ["#c5df88", "#659659", "#87604e", "#534547"],
    ["#98ce83", "#4d8c59", "#665744", "#42404b"],
  ],
  plain: [
    ["#e7cc78", "#9ca14c", "#a17b52", "#67514b"],
    ["#d3ce86", "#829b64", "#8e846c", "#5a6261"],
    ["#e3c369", "#a59a49", "#85735c", "#575060"],
    ["#f4ce71", "#b69853", "#ac7550", "#6a4d4c"],
  ],
  city: [["#b7b7a6","#87928d","#777281","#444050"]],
  town: [["#e2cf9b", "#bdab88", "#978575", "#6f6963"]],
};
function groundTile(x, y, w, floating) {
  if(drawStoryLedge(x,y,w,floating))return;
  if (room.theme === "snow") {
    ice(x, y, w, floating);
    return;
  }
  const palettes = earth[room.theme],
    colors = palettes[room.tone % palettes.length],
    h = floating ? 13 : view.height - y;
  const seed = Math.round(x + cam);
  x = Math.round(x);
  if (floating && room.theme !== "town") {
    for (let k = 4; k < w - 10; k += 9) {
      const depth = 3 + ((seed + k * 7) % 11);
      rect(x + k, y + h - 2, 11, depth, colors[3]);
      rect(x + k + 1, y + h - 2, 7, depth - 2, colors[2]);
      if ((k + seed) % 4 === 0) {
        rect(x + k + 4, y + h - 3, 2, depth + 4, colors[1]);
        rect(x + k + 6, y + h + 1, 3, 2, colors[0]);
      }
    }
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  rect(x, y, w, h, colors[3]);
  rect(x + 1, y + 2, w - 2, h - 4, colors[2]);
  rect(x, y, w, 6, colors[1]);
  rect(x, y, w, 3, colors[0]);
  const left = Math.max(0, Math.floor((-x - 12) / 12) * 12),
    right = Math.min(w, view.width - x + 12);
  for (let k = left; k < right; k += 12) {
    let q = Math.abs((k * 47 + seed * 3) % 19);
    rect(x + k, y + 2, 5, 2 + (q % 4), colors[0]);
    rect(x + k + 4, y + 8, 3, 2, colors[3]);
    if (!floating) {
      rect(x + k + 2, y + 13 + (q % 7), 3 + (q % 5), 2, colors[3]);
      if (q % 3 === 0) rect(x + k + 6, y + 25 + (q % 4), 4, 2, colors[3]);
    }
  }
  ctx.restore();
  if (room.theme !== "town") {
    for (let k = left + 5; k < right - 3; k += 12) {
      const v = (seed + k * 7) % 17;
      if (v < 5) {
        rect(x + k, y - 2, 2, 3, colors[1]);
        rect(x + k + 2, y - 4, 1, 4, colors[1]);
        if (v === 0) rect(x + k + 1, y - 5, 3, 2, "#fff1aa");
      }
    }
  }
}
// The same artwork marks an element on the field, equipment and character sheet.
const elementImages = new Map();
function elementArt(element) {
  if (!Object.hasOwn(rules.ELEMENT_LABELS, element)) return null;
  if (!elementImages.has(element))
    elementImages.set(element, imageAt("assets/world/elements/" + element + ".png"));
  return elementImages.get(element);
}
// Clip the existing element art to its silhouette for labels painted over the scene.
const monsterIconOutlines = {
  fire: "M51 4L53 5L54 18L59 23L59 25L62 27L66 34L66 47L69 43L70 32L77 39L81 48L82 63L78 75L67 87L54 92L44 92L30 86L20 75L16 65L16 50L18 43L24 33L26 34L26 40L28 44L32 47L35 46L32 33L34 22L38 15Z",
  water: "M47 9L51 11L52 15L54 16L56 21L64 31L66 36L68 37L68 39L70 40L75 52L75 66L71 75L63 83L54 87L42 87L33 83L25 75L21 66L21 52L23 46Z",
  metal: "M56 9L61 9L84 17L91 39L45 87L39 86L35 83L32 83L30 81L27 81L25 79L8 73L6 71L6 66L8 64L13 47L19 41L21 41L27 34L29 34L35 27L37 27L42 21L44 21L50 14L52 14Z",
  earth: "M59 3L62 5L70 28L77 32L78 57L82 65L79 69L75 81L71 85L67 86L61 91L42 91L23 82L17 64L22 50L23 42L30 36L41 13Z",
  wood: "M82 6L86 6L88 9L88 37L83 56L79 63L77 64L77 66L69 74L67 74L65 77L59 80L46 83L31 82L25 80L25 83L20 91L10 89L8 85L14 80L18 73L13 60L13 44L21 28L31 19L39 15L58 10L78 8Z",
  moon: "M47 4L59 4L65 7L63 10L53 14L44 26L42 33L42 43L48 57L58 65L64 67L75 68L83 66L85 64L89 66L85 75L76 84L69 88L59 91L41 90L28 84L19 76L19 74L14 69L9 55L9 40L12 30L15 27L16 23L30 10Z",
  sun: "M47 5L51 7L52 13L56 21L55 23L59 24L60 26L73 18L77 18L78 21L72 33L70 34L72 41L75 40L80 43L86 44L90 47L88 50L78 53L76 55L72 54L72 57L69 60L73 63L78 76L71 76L60 69L54 72L55 76L49 89L45 87L44 81L41 76L42 72L36 69L31 73L19 77L18 74L20 72L20 69L24 61L27 60L25 59L24 54L20 55L6 48L10 44L16 43L21 40L24 41L24 38L27 35L23 32L18 19L23 18L36 26L41 23L40 20Z",
};
const monsterIcons = new Map();
function monsterElementIcon(element) {
  if (!Object.hasOwn(monsterIconOutlines, element)) return null;
  if (monsterIcons.has(element)) return monsterIcons.get(element);
  const image = elementArt(element);
  const icon = document.createElement("canvas");
  icon.width = icon.height = 96;
  icon.className = "element-icon";
  icon.setAttribute("role", "img");
  icon.setAttribute("aria-label", rules.ELEMENT_LABELS[element] + "屬性");
  function paint() {
    const brush = icon.getContext("2d");
    brush.clip(new Path2D(monsterIconOutlines[element]));
    brush.drawImage(image, 0, 0, 96, 96);
  }
  if (image.naturalWidth) paint();
  else image.addEventListener("load", paint, { once: true });
  monsterIcons.set(element, icon);
  return icon;
}
const monsterNameWidths = new Map();
function drawMonsterName(type, x, foot) {
  const icon = monsterElementIcon(type.element);
  const baseline = Math.round(foot + 10);
  if (icon) {
    const size = 9, gap = 2;
    if (!monsterNameWidths.has(type.name)) {
      ctx.save();
      ctx.font = captionFont(8);
      monsterNameWidths.set(type.name, ctx.measureText(type.name).width);
      ctx.restore();
    }
    const left = Math.round(x - (size + gap + monsterNameWidths.get(type.name)) / 2);
    ctx.drawImage(icon, left, baseline - size, size, size);
    x += (size + gap) / 2;
  }
  caption(type.name, x, baseline, "#fff4d9", 8);
}
function captionFont(size) {
  return "bold " + size + 'px system-ui,"PingFang TC",sans-serif';
}
function caption(t, x, y, color = "#fff4d5", size = 8) {
  ctx.save();
  ctx.font = captionFont(size);
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = "#27333c";
  ctx.strokeText(t, Math.round(x), Math.round(y));
  ctx.fillStyle = color;
  ctx.fillText(t, Math.round(x), Math.round(y));
  ctx.restore();
}
function drawClimbingRope([anchor, top, bottom]) {
  const x = Math.round(anchor - cam);
  if (x < -14 || x > view.width + 14) return;
  const aligned = Math.abs(p.x - anchor) <= 9;
  const near = aligned && p.y >= top && p.y - ropeGripHeight <= bottom;
  rect(x - 2, top - 6, 5, bottom - top + 6, "#53352c");
  rect(x - 1, top - 6, 3, bottom - top + 5, "#bd7943");
  for (let y = top + 1; y < bottom - 2; y += 5) {
    rect(x - 1, y, 2, 2, near ? "#fff7ac" : "#efd290");
    rect(x + 1, y - 1, 1, 2, "#f7c779");
    rect(x, y + 2, 2, 1, "#7b472b");
  }
  rect(x - 4, top - 7, 9, 7, "#503529");
  rect(x - 3, top - 6, 7, 4, "#c38144");
  rect(x - 2, top - 6, 4, 2, "#ffe7a5");
  rect(x - 3, bottom - 5, 7, 5, "#523a2a");
  rect(x - 2, bottom - 4, 5, 2, "#f8cb82");
  // The first movement lesson teaches jumping onto a rope.
  if (aligned && !hero.downed && !p.rope && p.ground && p.y === top)
    caption(actionHint("down"), x + 16, top - 24, "#fff0a7", 10);
}
function drawSecretMotes() {
  for (let i = 0; i < 26; i++) {
    const x = (i * 173) % room.width + 6 * Math.sin(i + time * .5) - cam;
    if (x < 0 || x > view.width) continue;
    const y = 80 + (i * 43) % 171 + 6 * Math.sin(i * 3 + time);
    glint(x, y, 1.2 + .65 * Math.sin(i + time * 2), "#fff0a8");
  }
}
function portal(g) {
  const x = Math.round(g.x - cam),
    y = g.y;
  if (x < -28 || x > view.width + 28) return;
  ctx.save();
  ctx.translate(x, y);
  const secret = regions[g.to].hidden;
  if (secret && !hero.visited.includes(g.to) &&
      (Math.abs(p.x - g.x) > 38 || Math.abs(p.y - y) > 32)) {
    for (let i = 0; i < 3; i++) {
      const phase = time * 2 + i * 2;
      glint((i - 1) * 7, -7 - 3 * i + 2 * Math.sin(phase), 2 + Math.cos(phase), "#fff1a0");
    }
    ctx.restore();
    return;
  }
  const glow = 0.65 + Math.sin(time * 3 + g.x) * 0.12;
  rect(-15, -3, 30, 3, "#596667");
  rect(-11, -5, 22, 2, "#a7cec3");
  ctx.globalAlpha = glow;
  ctx.strokeStyle = regions[g.to].bossId != null ? "#ff947b" : secret ? "#ffd372" : "#8ff3da";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, -15, 10, 18, 0, Math.PI, 2 * Math.PI);
  ctx.stroke();
  rect(-11, -16, 2, 13, "#92ebcf");
  rect(9, -16, 2, 13, "#92ebcf");
  ctx.globalAlpha = 0.4;
  rect(-8, -20, 16, 16, "#5bbbb9");
  ctx.globalAlpha = 1;
  for (let i = 0; i < 3; i++)
    rect(
      ((i * 11) % 15) - 6,
      -4 - ((time * 13 + i * 12) % 27),
      2,
      2,
      "#fff1a0",
    );
  ctx.restore();
  if (room.facility || regions[g.to].facility) return;
  if (room.district) drawWaySign(g.to, x, y - 29);
  else caption(regions[g.to].name+(hero.level<regions[g.to].minLevel?" · Lv."+regions[g.to].minLevel:""), x, y - (room.zone ? 52 : 36), "#fff0b3", 9);
}
// Native orientation of the field artwork. Head-on artwork uses 0 and keeps its details.
const monsterFacing = {
  0:-1, 2:-1, 3:-1, 5:-1, 6:-1, 7:0, 8:-1, 9:-1, 10:0, 11:-1, 12:-1,
  13:-1, 14:-1, 15:-1, 16:-1, 18:-1, 19:1, 20:1, 21:0, 22:1, 23:-1, 24:0, 25:1,
};
function monsterFlip(m) {
  const facing = monsterFacing[m.type.id];
  return !!facing && facing !== m.dir;
}
function fieldGait(m) {
  const phase = m.phase * Math.PI / 2;
  const wave = Math.sin(phase), lift = Math.abs(wave);
  const moving = !(m.stun > time || m.cast || m.hurt > .15);
  const id = m.type.id;
  if (!moving || reducedFlash.matches) return { lift:0, stretch:1, lean:0 };
  if ([18,22,23].includes(id)) return { lift:3*lift, stretch:1+.055*Math.cos(2*phase), lean:.035*wave };
  if (id === 25) return { lift:.6*lift, stretch:1, lean:.014*wave };
  if (id === 24) return { lift:0, stretch:1, lean:.065*wave };
  if (id === 21) return { lift:1.2*lift, stretch:1, lean:.055*wave };
  return { lift:2*lift, stretch:1+.022*wave, lean:.045*wave };
}
function actor(id, cell, x, y, flip = false) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(flip ? -actorScale : actorScale, actorScale);
  ctx.drawImage(
    imagesByKey.actors,
    cell * 160,
    id * 160,
    160,
    160,
    -40,
    -73,
    80,
    80,
  );
  ctx.restore();
}
function sceneOffsetY() {
  if (room.facility)
    return Math.round(
      (view.height - room.width / 2) / 2 - groundY + room.width * 0.415,
    );
  return Math.min(Math.round((view.height - 294) * 0.79), view.hudTop - groundY - 22);
}
// The playable floor ends at the existing physics bounds. Extra viewport
// width shows dimmed scenery, with a pair of inward-facing ward stones.
function drawArenaFloor(w,top){
  const left=Math.round(-cam),right=left+room.width;
  groundTile(left,groundY,room.width,false);
  for(const side of [1,-1]){
    const edge=side===1?left:right;
    if(edge< -20 || edge>w+20)continue;
    ctx.save();ctx.translate(edge,groundY);ctx.scale(side,1);
    const sky=-groundY-top;
    rect(-w,sky,w,-sky+view.height,"#10152a80");
    rect(-w,0,w,view.height,"#12172bea");
    const mist=ctx.createLinearGradient(-32,0,12,0);
    mist.addColorStop(0,"#14162b00");mist.addColorStop(.68,"#14162b99");mist.addColorStop(1,"#14162b00");
    ctx.fillStyle=mist;ctx.fillRect(-32,sky,44,view.height);
    const light=ctx.createLinearGradient(0,-133,0,0);
    light.addColorStop(0,"#ffd88600");light.addColorStop(1,"#ffdf84d9");
    ctx.fillStyle=light;ctx.fillRect(7,-133,1.5,110);
    for(let j=0;j<3;j++){
      const y=-43-j*24;
      linePath([[6,y-4],[10,y],[6,y+4]],"#392738",3);
      linePath([[6,y-4],[10,y],[6,y+4]],"#f8d58a",1.4);
    }
    rect(1,-5,13,6,"#292336");rect(2,-4,11,2,"#cc9451");
    rect(3,-20,9,16,"#312739");rect(5,-19,5,13,"#775055");
    rect(2,-21,11,3,"#f1c779");
    poly([[1,-27],[7.5,-36],[14,-27],[7.5,-19]],"#362839");
    poly([[3,-27],[7.5,-34],[12,-27],[7.5,-21]],"#ffc36b");
    poly([[5,-27],[7.5,-31],[10,-27],[7.5,-24]],"#fffbe2");
    ctx.restore();
  }
}


function drawField(w) {
  const districtBg = districtViews[roomId];
  const bg = storyLandscape() || (
    districtBg?.complete && districtBg.naturalWidth
      ? districtBg
      : imagesByKey[room.district ? "grove" : room.theme]);
  const top = sceneOffsetY();
  if (room.facility) {
    ctx.fillStyle = "#27202a";
    ctx.fillRect(0, 0, w, view.height);
    ctx.translate(0, top);
    drawInterior();
    return;
  }
  const skyHeight = Math.max(1, top + 294);
  const sampleWidth = Math.min(bg.width, (w * bg.height) / skyHeight);
  // Keep the distant scenery anchored to the viewport throughout this room.
  ctx.drawImage(
    bg,
    (bg.width - sampleWidth) * 0.5,
    0,
    sampleWidth,
    bg.height,
    0,
    0,
    w,
    skyHeight,
  );
  if (room.tone > 0 && room.theme !== "snow") {
    ctx.fillStyle = ["", "#ffe49113", "#4264811a", "#f992421e"][room.tone];
    ctx.fillRect(0, 0, w, skyHeight);
  }
  ctx.translate(0, top);
  if (room.district) {
    drawTown();
    if (roomId === "town") drawTown(true);
  }
  const special=room.bossId!=null && mobs.find(m=>m.hp>0 && m.finale);
  if(special){
    const f=special.finale;
    if(f.art==="lesson")drawLessonBackdrop(special,f);
    if(f.art==="eclipse")drawEclipseBackdrop(special,f);
  }
  if(room.bossId===33)drawCitadel(mobs.find(m=>m.type.id===33 && m.hp>0) || null,Math.round(room.width/2-cam),groundY);
  for (const [x, y, len] of room.ledges)
    if (x + len >= cam && x <= cam + w) {
      if (room.district) drawTownTerrace(x - cam, y, len);
      else groundTile(x - cam, y, len, true);
    }
  if (room.district) {
    if (roomId !== "town") drawTown(true);
    drawTownStairs();
    drawTownRoad();
  }
  else if(room.bossId!=null)drawArenaFloor(w,top);
  else if(room.width < w)groundTile(0,groundY,w,false);
  else groundTile(-cam, groundY, room.width, false);
  if (room.cache) drawSecretMotes();
  for (const rope of room.ropes || []) drawClimbingRope(rope);
  for (const gate of playablePortals()) portal(gate);
  if (roomId === "snow") for (const b of bells) bell(b);
  if (roomId==="learnAttack")drawLessonBells();
  if(typeof drawJourneyWorld==="function")drawJourneyWorld();
  drawMonsterFalls();
  for (const m of mobs) {
    const x = Math.round(monsterDrawX(m) - cam);
    if(m.type.id===33){if(m.hp>0)drawBodyAilments(m,x,m.y,76);continue;}
    const margin=Math.max(40,m.h*monsterCellWidth*.5/(monsterMotionArt[m.type.id]?.height||100));
    if (m.hp <= 0 || x < -margin || x > w + margin) continue;
    const cell = m.poseHold > time ? 4 : m.hurt > 0 ? (m.hurt > 0.15 ? 4 : 5) : Math.floor(m.phase) % 4;
    ctx.save();
    shiftHitSprite(m.impactBeat);
    if(m.maxHp && (m.lord || m.golden || m.elite))paintHuntRegalia(m,x);
    const bd=monsterBDPose(m);
    if(!bd)drawHitReaction(m);
    const beat=m.impactBeat;
    if (!reducedFlash.matches && (beat && time-beat.start<.3 ? time-beat.start<beat.flash : m.hurt>.2))
      ctx.filter = "brightness(1.65) saturate(.68)";
    if (monsterSheets.has(m.type.id)) {
      drawMonsterMotion(m, x, bd);
    } else if (m.type.fieldArt) {
      const img = imagesByKey[m.type.fieldArt];
      if (img?.naturalWidth) {
        const crop = m.type.artCrop;
        const gait = fieldGait(m.poseHold > time && m.frozenDrawing ? {...m,phase:m.frozenDrawing.phase} : m);
        const height = m.h * gait.stretch * (m.hurt > .16 ? .925 : 1);
        const width = m.h * crop[2] / crop[3] / gait.stretch;
        ctx.translate(x, Math.round(m.y - gait.lift));
        ctx.rotate((m.hurt > .16 ? -.07 : gait.lean) * m.dir);
        ctx.scale(monsterFlip(m) ? -1 : 1, 1);
        ctx.drawImage(img, ...crop, -width / 2, -height, width, height);
      }
    } else actor(m.type.id, cell, x, m.y, monsterFlip(m));
    ctx.restore();
    // Inspect the attack mask in the QA harness only. The scene shows actual impacts.
    if (debugContactMasks) drawThreatEdge(m,x);
    if (m.type.id === royalSlimeId) drawRoyalCore(x, m);
    drawBodyAilments(m, x, m.y, m.h);
    if(!m.lord && m.type.id!==room.bossId)overheadHealth(x, m.y - m.h - 5, 32, m.hp, m.type.hp);
    drawMonsterName(m.type, x, m.y);
  }
  if(special){
    const m=special,f=m.finale,x=m.x-cam,y=m.y-(f.art==="lesson"?m.h/2:37);
    const r=f.art==="lesson"?30:40;
    ctx.save();
    ctx.translate(Math.round(x),Math.round(y));
    const a=reducedFlash.matches?0:(f.duration-f.left)*.85;
    const color=f.art==="lesson"?"#9cfbff":"#ffda91";
    ellipseLine(0,0,r,r,"#192947",3);
    ellipseLine(0,0,r,r,color,1.3);
    for(let i=0;i<6;i++){
      const b=i*Math.PI/3+a;
      glint(r*Math.cos(b),r*Math.sin(b),4,color);
    }
    ctx.restore();
    if(f.art==="lesson")drawLessonFinale(m,f);
    if(f.art==="eclipse")drawEclipseFinale(m,f);
  }
}
function overheadHealth(x, y, width, hp, maxHp) {
  if (hp <= 0 || hp >= maxHp) return;
  rect(x - width / 2, y, width, 4, "#20332b");
  rect(x - width / 2 + 1, y + 1,
    Math.max(1, Math.round((width - 2) * hp / maxHp)), 2, "#8fdf80");
}
const lootColors = {
  D: "#d0c6ae", C: "#93d6a9", B: "#91c4ee", A: "#d7a7ed",
  S: "#ffce7a", SS: "#ffd979",
};
const gemTiers = new Map(Object.entries(rules.ENHANCE_GEMS).map(([tier, id]) => [id, tier]));
function drawLootItem(l, x, y, inFlight) {
  const item = catalog.items[l.id];
  const tier = item?.tier || gemTiers.get(l.id);
  const color = lootColors[tier] || (l.id ? "#fff4d5" : "#ffdc7d");
  if (item) {
    if (item.type==="equipment" && !item.cardOf) {
      const quality=equipmentQuality(item);
      const glow=["#ffffff","#66ff86","#55baff","#ffcf38"][quality];
      ctx.save();
      ctx.shadowColor=glow;
      ctx.shadowBlur=6+quality*2;
      const shaft=ctx.createLinearGradient(0,y,0,y-17-quality*3);
      shaft.addColorStop(0,glow+"df");
      shaft.addColorStop(.45,glow+"70");
      shaft.addColorStop(1,glow+"00");
      ctx.fillStyle=shaft;
      ctx.fillRect(x-5,y-17-quality*3,10,17+quality*3);
      rect(x-7,y,14,2,glow);
      if(quality>0){
        rect(x-8,y-9,1,6,glow);
        rect(x+7,y-13,1,8,glow);
      }
      if(quality===3){rect(x+5,y-16,5,1,glow);rect(x+7,y-18,1,5,"#fff6ce");}
      ctx.restore();
    }
    const im = iconFor(l.id);
    if (im) ctx.drawImage(im, x - 7, y - 13, 14, 14);
    else rect(x - 4, y - 9, 8, 8, color);
  } else {
    rect(x - 3, y - 6, 7, 5, "#b8863e");
    rect(x - 3, y - 7, 6, 5, "#ffdb61");
    rect(x - 2, y - 6, 2, 2, "#fff3af");
  }
  if (!inFlight && !item) caption(String(l.count), x + 6, y + 5, color, 7);
}
function drawLoot() {
  if (!loot.length && !pickups.length) return;
  ctx.save();
  for (const item of loot) {
    const x = Math.round(item.x - cam);
    if (x >= -8 && x <= view.width + 8)
      drawLootItem(item, x, Math.round(lootDrawY(item)), false);
  }
  for (const item of pickups) {
    const t = clamp((time - item.start) / pickupFlight, 0, 1);
    const ease = t * t * (3 - 2 * t);
    const lift = reducedFlash.matches ? 0 : Math.sin(Math.PI * t) * 10;
    const x = item.x + (p.x + p.dir * 5 - item.x) * ease;
    const y = item.y + (stairFootY() - 12 - item.y) * ease - lift;
    ctx.save();
    ctx.translate(Math.round(x - cam), Math.round(y));
    ctx.scale(1 - ease * 0.55, 1 - ease * 0.55);
    ctx.globalAlpha = Math.min(1, (1 - t) * 5);
    drawLootItem(item, 0, 0, true);
    ctx.restore();
  }
  ctx.restore();
}
// Give near-simultaneous contacts a small vertical stagger. Pick a lane
// only once, so knockback and the disappearance of a neighbour cannot jitter it.
function hitLane(f,x,y) {
  if(f.lift!==undefined)return f.lift;
  if(f.axeReturn)return f.lift=13*f.row;
  const nearby=[];
  for(const other of floaters){
    if(other===f)break;
    if(other.lift===undefined || other.ttl<.4 || other.cancelled)continue;
    if(f.cutLabels && other.cutLabels===f.cutLabels)continue;
    const ox=other.x-cam+(other.target ? other.target.x-other.originX : 0);
    if(Math.abs(x-ox)>20)continue;
    nearby.push(other.y+(other.target ? other.target.y-other.originY : 0)-other.lift);
  }
  const spacing=f.critical ? 17 : f.vital ? 12 : 14;
  let lift=0;
  for(const v of nearby.sort((a,b)=>b-a)){
    if(Math.abs(v-y+lift)<spacing)lift=y-v+spacing;
  }
  return f.lift=Math.min(2*spacing,lift);
}
function drawHitNumber(f,x,y){
  const {inks,draw}=battleType;
  const calm=reducedFlash.matches;
  const age=Math.max(0,1-f.ttl);
  let value=f.damage,combo=false,tempo=age;
  if(f.cutLabels){
    // One live number per target. Rejected predictions cannot count towards a total.
    let last;
    value=0;
    for(const h of f.cutLabels)if(!h.cancelled){last=h;value+=h.damage;}
    if(last!==f)return;
    combo=f.cutStage>1;
  }else if(f.comboTotal!==undefined && time>=f.revealAt){
    value=f.comboTotal;
    combo=true;
    tempo=time-f.revealAt;
  }
  const skill=f.frost ? skillInks.ice : skillInks[skillArt[f.skillKey]?.[1]] || weaponInks[f.skillWeapon];
  const ink=combo ? inks.combo : f.critical ? inks.critical : skill || inks.normal;
  const scale=(combo ? 1.23 : f.critical ? 1.4 : skill ? 1.08 : 1);
  const phase=calm?1:Math.min(1,tempo/(combo ? .24 : .17));
  const bounce=Math.sin(phase*Math.PI);
  const punch=1+.16*(1-phase)+.13*Math.sin(phase*2*Math.PI)*(1-phase);
  const shake=f.critical && !calm ? Math.sin(tempo*135)*Math.max(0,1-tempo/.1)*1.7 : 0;
  y-=hitLane(f,x,y)+3+bounce*(combo?6:2);
  draw((f.critical?'✦':'')+value,ink,x+shake,y,scale*punch);
  if(f.critical && phase<.8){
    const distance=scale*(String(value).length*4.5+6)+phase*7;
    for(const side of [-1,1]){
      const cx=Math.round(x+side*distance),cy=Math.round(y-(side<0?11:4)-phase*6);
      const r=Math.ceil((.8-phase)*3);
      rect(cx-r,cy,2*r+1,1,'#ffce39');
      rect(cx,cy-r,1,r*2+1,'#fffde1');
    }
  }
}
function drawFloaters() {
  let gain=0;
  for (const f of floaters) {
    if(f.experience){gain+=f.experience;continue;}
    const x = f.x - cam + (f.target ? f.target.x - f.originX : 0);
    const y = f.y + (f.target ? f.target.y - f.originY : 0);
    ctx.globalAlpha = Math.min(1, f.ttl * 3);
    if(f.damage!==undefined){
      drawHitNumber(f,x,y);
    }else if(f.text==="MISS"){
      battleType.draw(f.text,battleType.inks.miss,x,y-3-hitLane(f,x,y),.87);
    }else if(f.vital || f.loss){
      const age=1-f.ttl;
      const shake=f.loss && !reducedFlash.matches ? Math.sin(age*120)*2*Math.max(0,1-age/.14) : 0;
      battleType.draw(f.text,battleType.inks[f.vital || 'loss'],x+shake,
        y-hitLane(f,x,y)-4,f.vital ? .88 : 1.07);
    }else{
      caption(f.text, x, y, f.color, 10);
    }
  }
  ctx.globalAlpha = 1;
  battleType.experience(gain);
}

// Localized effects use the combat clock and never obscure the HUD.
const visualPreferences={echo:true,sparks:true,calm:false};
const strikes = [],
  systemCalm = matchMedia("(prefers-reduced-motion: reduce)"),
  reducedFlash = {get matches(){ return systemCalm.matches || visualPreferences.calm; }};
function protectedAlpha() {
  return reducedFlash.matches
    ? 0.64
    : 0.34 + 0.66 * (0.5 + 0.5 * Math.cos(p.safe * 17));
}
function impact(x, y, kind, dir, delay = 0, contact = null) {
  strikes.push({ x, y, kind, dir, start: time + delay, contact });
}

// Loot and rewards resolve immediately. Only this drawing survives the kill.
function markMonsterFall(m,damage,push,elapsed=0,weapon,chain=0,gale=0,magic=false){
  if(!monsterMotionArt[m.type.id] || m.fallShown || !m.h)return;
  m.fallShown=true;
  const heavy=!magic && heavyReaction(m.type,damage,gale,weapon);
  const fixed=magic || m.type.id===33 || (!heavy && arenaBosses.has(m.type.id)) || m.stunFall || m.freeze>time || m.stun>time;
  if(m.type.id===33)spark(m.x,m.y-36,"#98ffff",20);
  strikes.push({kind:"fall",start:time,elapsed,weapon,chain,beat:m.impactBeat,x:m.x,y:m.y,type:m.type,h:m.h,heavy,dir:-push,
    stun:m.stun,freeze:m.freeze,stunFall:m.stunFall,push:fixed?0:push});
}
function drawMonsterFalls(){
  for(const hit of strikes){
    if(hit.kind!=="fall")continue;
    const age=time-hit.start;
    if(age<0 || age>=.28)continue;
    const fade=clamp((age-.155)/.125,0,1),motion=reducedFlash.matches?0:fade;
    const pause=hit.beat?clamp(hit.beat.start+hit.beat.hold-hit.start,0,.10):0;
    const motionAge=Math.max(0,age-pause);
    const poseAge=motionAge+hit.elapsed*Math.max(0,1-motionAge/.15);
    const bd=monsterBDFrame(hit,hit.heavy,hit.dir,poseAge,true);
    const profile=monsterBDProfile(hit.weapon,hit.heavy,hit.chain);
    const dx=reducedFlash.matches?0:hit.push*profile.speed*Math.min(motionAge,profile.push);
    const x=Math.round(clamp(hit.x+dx,6,room.width-6)-cam);
    ctx.save();
    if(hit.type.id!==33)shiftHitSprite(hit.beat);
    ctx.globalAlpha=1-fade;
    if(hit.beat && !reducedFlash.matches && time-hit.beat.start<hit.beat.flash)
      ctx.filter="brightness(1.65) saturate(.68)";
    if(hit.type.id===33){
      if(bdAtlas.naturalWidth)ctx.drawImage(bdAtlas,bd.sx+40,bd.sy+33,112,112,x-23,hit.y-60,46,46);
      ctx.restore();
      continue;
    }
    const scale=hit.h/monsterMotionArt[hit.type.id].height;
    ctx.translate(x,Math.round(hit.y)-bd.lift);
    ctx.scale(hit.dir,1);
    const w=monsterCellWidth*scale,h=monsterCellHeight*scale;
    const y=-monsterFoot*scale;
    const clip=h*(1-motion*.9);
    const ready=bdAtlas.naturalWidth>0;
    const sheet=storyMonsterSheet(ready?null:hit.type.id);
    if(sheet?.width)ctx.drawImage(sheet,ready?bd.sx:0,ready?bd.sy:0,monsterCellWidth,clip/scale,-w/2,y,w,clip);
    if(!reducedFlash.matches && fade>0){
      ctx.globalAlpha=1-fade*fade;
      const wide=hit.h*.32;
      for(let i=0;i<10;i++){
        const x=Math.round((i%5-2)*wide*(.4+fade*.38)),dy=Math.round(y+clip-(i*7%12)+fade*8);
        if(i%3===0)glint(x,dy,3*(1-fade),"#fffad4");
        else rect(x,dy,2,2,i%2?"#ffc06f":"#9ffff0");
      }
    }
    ctx.restore();
  }
}

function drawHitReaction(m) {
  const r=m.reaction;
  if (!r || reducedFlash.matches || m.cast || m.releaseUntil>time) return;
  const t=(time-r.start)/(r.hold+.10);
  if (t>=1 || t<0) return;
  const [dx,dy]=r.kick, snap=(1-t)**2;
  let up=dy*snap;
  // Chops lift then settle. Hammers compress at the feet before rebounding.
  if (r.weapon.startsWith("axe")) up=dy*Math.sin(Math.PI*t);
  if (r.weapon==="dice") up=dy*Math.abs(Math.cos(t*Math.PI*2))*(1-t);
  // A shared recoil already moves the body. Avoid snapping it forward again.
  const push=m.recoil ? Math.sign(m.recoil.to-m.recoil.from)*Math.min(1,dx) : r.dir*dx;
  ctx.translate(Math.round(push*snap),-Math.round(up));
  if (r.weapon.startsWith("mace")) {
    const crush=.035*dy*snap;
    ctx.translate(0,m.y);
    ctx.scale(1,1-crush);
    ctx.translate(0,-m.y);
  }
}
