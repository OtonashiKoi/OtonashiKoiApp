// Apply server turns in order, with the same contact delay for both sides.
const FISH_CONTACT_MS = 480;
class FishArrival {
  constructor(node){this.node=node;}
  clear(){clearTimeout(this.timer);this.node.hidden=true;}
  show(battle){
    this.clear();
    const remaining=Math.min(1600,Math.max(0,battle?.introMs ?? 1600));
    if(!battle || !remaining)return;
    this.node.querySelector('span').textContent=battle.name;
    this.node.style.setProperty('--intro-delay',(remaining-1600)+'ms');
    void this.node.offsetWidth;
    this.node.hidden=false;
    this.timer=setTimeout(()=>this.clear(),remaining);
  }
}
class FishEncounter {
  constructor(water, preview, enabled) {
    this.water = water;
    this.boss = document.getElementById('boss');
    this.arrival = new FishArrival(document.getElementById('enemy-alert'));
    this.health = document.getElementById('health');
    this.canvas = document.getElementById('projectiles');
    this.ink = this.canvas.getContext('2d');
    this.bubbleSprites = {
      plain: this.makeBubble(198), sash: this.makeBubble(164), crown: this.makeBubble(42)
    };
    this.preview = preview;
    this.enabled = enabled;
    this.active = false;
    this.nextVisit = 0;
    this.targets = new Map();
  }

  start(now, battle) {
    this.active = true;
    this.battle = battle;
    this.opened = false;
    this.water.dataset.battle='true';
    if(new URLSearchParams(location.search).get('intro')!=='off')this.arrival.show(battle);
    this.boss.className = '';
    this.boss.hidden = false;
    this.boss.querySelector('.monster-name').textContent = battle.name;
    const img = this.boss.querySelector('img');
    if (battle.image) img.src = battle.image;
    else img.removeAttribute('src');
    img.alt = battle.name;
    this.health.setAttribute('aria-label', battle.name + ' 血量');
    this.lastHit = -Infinity;
    this.flights = [];
    this.setHealth(Math.ceil(100 * battle.hp / battle.maxHp));
  }

  stop(now) {
    this.strikeMotion?.cancel();
    this.strikeMotion = null;
    this.active = false;
    this.water.dataset.battle='false';
    this.arrival.clear();
    this.boss.hidden = true;
    this.flights = [];
    this.planDispersal(now);
    this.targets.clear();
    this.ink.clearRect(0, 0, this.water.clientWidth, this.water.clientHeight);
  }

  setHealth(percent) {
    this.health.setAttribute('aria-valuenow', percent);
    this.health.firstElementChild.style.transform = 'scaleX(' + percent / 100 + ')';
    document.getElementById('hp-value').textContent = percent + '%';
  }

  // Fit every participant, including viewers who first speak during the fight.
  arrange(fishes, width, height, ordinaryScale) {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const canvasWidth = this.water.clientWidth;
    if (this.canvas.width !== Math.round(canvasWidth * ratio) || this.canvas.height !== Math.round(height * ratio)) {
      this.canvas.width = Math.round(canvasWidth * ratio);
      this.canvas.height = Math.round(height * ratio);
      this.ink.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    fishes = fishes.filter(f => !f.dead);
    if (!this.active || !fishes.length) return ordinaryScale;
    const target = this.boss.querySelector('img').getBoundingClientRect();
    this.aimX = target.x + target.width * .32;
    this.aimY = target.y + target.height * .55;
    const priority=f=>f.role==='tank'?2:f.role==='support'?0:1;
    const lines=[0,1,2].map(rank=>fishes.filter(f=>priority(f)===rank).sort((a,b)=>a.order-b.order)).filter(line=>line.length);
    if(lines.length>1)return this.arrangeLines(lines,width,height,ordinaryScale);
    const area = width * .49;
    let scale = 0, columns = 1;
    for (let cols = 1; cols <= fishes.length; cols++) {
      const rows = Math.ceil(fishes.length / cols);
      const slotsAcross = cols + (rows > 1 ? .5 : 0);
      const candidate = Math.min(ordinaryScale, area / (slotsAcross * 138), height / (rows * 114 + 50));
      if (candidate > scale) { scale = candidate; columns = cols; }
    }
    const rows = Math.ceil(fishes.length / columns);
    const headroom = 50 * scale;
    // Keep existing order when a repeat chatter becomes the most recent viewer.
    fishes.sort((a,b) => a.order - b.order);
    this.targets.clear();
    fishes.forEach((f, i) => {
      const col = i % columns, row = Math.floor(i / columns);
      const rowCount = Math.min(columns, fishes.length - row * columns);
      const pitch = area / (rowCount + (rows > 1 ? .5 : 0));
      const stagger = rows === 1 ? 0 : (row % 2 ? .25 : -.25);
      let centerX = area / 2 + (col - (rowCount - 1) / 2 + stagger) * pitch;
      let centerY = headroom + (height - headroom) * (row + .5) / rows;
      if (rows === 1 && fishes.length > 1) {
        // Stagger the school so each mouth has a clear path to the boss.
        const depth = fishes.length === 2 ? col : 1 - Math.abs(2 * col / (rowCount - 1) - 1);
        centerX = 68 * scale + (.12 + .76 * depth) * (area - 136 * scale);
        centerY = headroom + 55 * scale + col / (rowCount - 1) * (height - headroom - 110 * scale);
      }
      this.targets.set(f, {
        x: Math.max(0, (centerX - 68 * scale) / Math.max(1, width - 136 * scale)),
        y: Math.max(0, (centerY - 55 * scale - headroom) / Math.max(1, height - 160 * scale))
      });
    });
    return scale;
  }

  arrangeLines(lines,width,height,ordinaryScale){
    const area=width*.58,most=Math.max(...lines.map(line=>line.length));
    let rows=1,scale=0;
    for(let depth=1;depth<=most;depth++){
      const columns=lines.reduce((n,line)=>n+Math.ceil(line.length/depth),0);
      const fit=Math.min(ordinaryScale,area/((columns+.32)*138),height/(depth*114+50));
      if(fit>scale){scale=fit;rows=depth;}
    }
    const cols=lines.map(line=>Math.ceil(line.length/rows));
    const pitch=area/(cols.reduce((a,b)=>a+b,0)+.32),headroom=50*scale;
    this.targets.clear();
    let offset=0;
    lines.forEach((line,band)=>{
      for(let col=0;col<cols[band];col++){
        const first=Math.floor(col*line.length/cols[band]),last=Math.floor((col+1)*line.length/cols[band]);
        for(let i=first;i<last;i++){
          const row=i-first,count=last-first,stagger=count>1?(row%2?.15:-.15):0;
          const x=(offset+col+.66+stagger)*pitch;
          const margin=55*scale,span=Math.max(0,height-headroom-2*margin);
          const t=count>1?row/(count-1):.5+.14*((offset+col)%2?1:-1);
          this.targets.set(line[i],{x:(x-68*scale)/Math.max(1,width-136*scale),
            y:t*span/Math.max(1,height-160*scale)});
        }
      }
      offset+=cols[band];
    });
    return scale;
  }

  gather(f, dt) {
    const target = this.targets.get(f);
    if (!target) return;
    f.departure = null;
    const step = Math.min(1, dt * 3.8);
    f.x += (target.x - f.x) * step;
    f.y += (target.y - f.y) * step;
    f.direction = 1;
  }

  planDispersal(now) {
    const school = [...this.targets.keys()].sort((a, b) => a.x - b.x);
    if (!school.length) return;
    const aspect = this.water.clientWidth / Math.max(1, this.water.clientHeight);
    const columns = Math.min(school.length, Math.max(1, Math.round(Math.sqrt(school.length * aspect))));
    // Give each fish its own patch of water. Preserve left/right and top/bottom
    // order along the way so neighbouring rows fan out instead of crossing.
    for (let col = 0; col < columns; col++) {
      const first = Math.round(col * school.length / columns);
      const last = Math.round((col + 1) * school.length / columns);
      const lane = school.slice(first, last).sort((a, b) => a.y - b.y);
      lane.forEach((f, row) => {
        const x = (col + .24 + Math.random() * .52) / columns;
        const y = (row + .18 + Math.random() * .64) / lane.length;
        f.departure = {
          fromX: f.x, fromY: f.y, x, y,
          start: now + 380 * (1 - (col + .5) / columns) + Math.random() * 240,
          duration: 2600 + Math.abs(x - f.x) * 1600 + Math.random() * 500
        };
      });
    }
  }

  swimOut(f, now) {
    const path = f.departure;
    const t = Math.min(1, Math.max(0, (now - path.start) / path.duration));
    const eased = t * t * (3 - 2 * t);
    f.x = path.fromX + (path.x - path.fromX) * eased;
    const bend = .035 * Math.sin(f.phase) * Math.sin(Math.PI * eased);
    f.y = Math.min(1, Math.max(0, path.fromY + (path.y - path.fromY) * eased + bend));
    f.direction = 1;
    if (t === 1) {
      f.departure = null;
      f.cruiseX = f.x;
    }
  }

  makeBubble(hue) {
    // Paint once per tint. A busy room can have 210 bubbles in flight.
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 48;
    const ink = sprite.getContext('2d');
    const shell = ink.createRadialGradient(20, 19, 2, 24, 24, 21);
    shell.addColorStop(0, 'rgba(255,255,255,.12)');
    shell.addColorStop(.65, 'hsla(' + hue + ',80%,70%,.28)');
    shell.addColorStop(.9, 'hsla(' + hue + ',87%,64%,.85)');
    shell.addColorStop(1, 'rgba(238,253,255,.95)');
    ink.beginPath();
    ink.arc(24, 24, 21, 0, 2 * Math.PI);
    ink.fillStyle = shell;
    ink.fill();
    ink.lineWidth = 2;
    ink.strokeStyle = 'rgba(45,71,99,.72)';
    ink.stroke();
    ink.lineCap = 'round';
    ink.beginPath();
    ink.arc(24, 24, 15.5, 3.65, 4.65);
    ink.lineWidth = 3.8;
    ink.strokeStyle = '#fff';
    ink.stroke();
    ink.beginPath();
    ink.arc(24, 24, 17, .4, 1.4);
    ink.lineWidth = 2.5;
    ink.strokeStyle = '#f9d4fa';
    ink.stroke();
    return sprite;
  }

  windUp(now) {
    this.strikeMotion?.cancel();
    const duration = FISH_CONTACT_MS + 170;
    this.strikeMotion = this.boss.querySelector('img').animate([
      {translate:'0', rotate:'0deg'},
      {offset:.5, translate:'5% -1%', rotate:'5deg', easing:'ease-in'},
      {offset:FISH_CONTACT_MS / duration, translate:'-11% 1%', rotate:'-7deg', easing:'ease-out'},
      {translate:'0', rotate:'0deg'}
    ], duration);
    this.strikeMotion.pause();
    this.strikeStart = now;
  }

  attack(fish, turn, now) {
    if (!this.active) return;
    if (turn.enemy) {
      this.flights.push({ fish, turn, start:now });
      return;
    }
    const rect = fish?.node.getBoundingClientRect();
    const mouthX = rect ? rect.x + rect.width * (fish.direction > 0 ? .82 : .18) : this.aimX;
    const mouthY = rect ? rect.y + rect.height * .5 : this.aimY;
    this.flights.push({ fromX:mouthX, fromY:mouthY, x:this.aimX, y:this.aimY, fish, turn, start:now,
      sprite: this.bubbleSprites[fish?.node.dataset.dress] || this.bubbleSprites.plain });
  }

  drawBurst(x, y, radius, progress) {
    const ctx = this.ink;
    ctx.globalAlpha = 1 - progress;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * .4;
      const distance = radius * (.75 + 1.5 * progress);
      const px = x + Math.cos(angle) * distance;
      const py = y + Math.sin(angle) * distance;
      const r = Math.max(.7, radius * .18 * (1 - progress * .6));
      ctx.moveTo(px + r, py);
      ctx.arc(px, py, r, 0, 2 * Math.PI);
    }
    ctx.fillStyle = '#c7f7ff';
    ctx.strokeStyle = '#457998';
    ctx.lineWidth = .75;
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  fire(now, scale, onImpact) {
    if (this.strikeMotion) {
      this.strikeMotion.currentTime = Math.max(0, now - this.strikeStart);
      if (this.strikeMotion.currentTime >= this.strikeMotion.effect.getTiming().duration) {
        this.strikeMotion.cancel();
        this.strikeMotion = null;
      }
    }
    this.ink.clearRect(0,0,this.water.clientWidth,this.water.clientHeight);
    if (now - this.lastHit > 320) this.boss.classList.remove('hit');
    const size = Math.max(.36,scale);
    for (const shot of this.flights) {
      const t = (now-shot.start)/FISH_CONTACT_MS;
      if (t >= 1 && !shot.turn.visualOnly && !shot.landed) {
        shot.landed = true;
        const turn = shot.turn;
        onImpact(shot.fish, turn);
        this.setHealth(Math.ceil(100 * turn.hp / this.battle.maxHp));
        if (!turn.enemy || !turn.hp) {
          this.lastHit = now;
          this.boss.classList.add(turn.hp ? 'hit' : 'defeated');
        }
      }
      if (!shot.sprite) continue;
      for (let i=0; i<3; i++) {
        const progress = t-i*.11;
        if (progress < 0 || progress >= 1.4) continue;
        const radius = (11-2*i)*size;
        if (progress >= 1) this.drawBurst(shot.x,shot.y,radius,(progress-1)/.4);
        else {
          const x = shot.fromX+(shot.x-shot.fromX)*progress;
          const y = shot.fromY+(shot.y-shot.fromY)*progress-Math.sin(Math.PI*progress)*14*size;
          this.ink.drawImage(shot.sprite,x-radius,y-radius,2*radius,2*radius);
        }
      }
    }
    this.flights = this.flights.filter(s => now-s.start < 820);
  }
}
