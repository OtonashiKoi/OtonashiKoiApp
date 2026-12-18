// Image.decode() alone still lets Chromium decode a large WebP again when
// committing its first canvas frame. Keep the decoded pixels in a drawable
// surface, with the same readiness contract used by the entry loader.
function sceneSurface(url,priority="auto"){
  if(typeof createImageBitmap!=="function" || location.protocol==="file:")return imageAt(url,priority);
  const surface=document.createElement("canvas");
  surface.src=new URL(url,document.baseURI).href; // Used by map previews.
  const receiver=surface.getContext("bitmaprenderer");
  if(!receiver)return imageAt(url,priority);
  surface.width=surface.height=0;
  const ready=fetch(url,{priority}).then(response=>{
    if(!response.ok)throw Error("Scene asset "+response.status);
    return response.blob();
  }).then(blob=>createImageBitmap(blob)).catch(async()=>{
    const image=imageAt(url,priority);
    await image.decode();
    return createImageBitmap(image);
  }).then(bitmap=>{
    surface.width=bitmap.width;
    surface.height=bitmap.height;
    receiver.transferFromImageBitmap(bitmap);
  });
  ready.catch(()=>{}); // Optional remote costumes may never be awaited.
  surface.decode=()=>ready;
  Object.defineProperties(surface,{
    naturalWidth:{get:()=>surface.width},
    naturalHeight:{get:()=>surface.height},
    complete:{get:()=>surface.width>0}
  });
  return surface;
}
// Artwork is loaded once for both the game and the read-only arena renderer.
const storyScenes={};
// Keep the order in sync with the two stone strips per map in tools/paint-city.cjs.
const cityScenes=["city1","city2","cityHidden","golemArena"];
for(const name of ["orchard","meadow","moon","sunset","town","foundry","garden","ledges","closed","open",...cityScenes,"cityStone"]){
  const url="assets/world/story/"+name+".webp";
  const image=["open","closed"].includes(name)?imageAt(url):sceneSurface(url);
  storyScenes[name]=image;
  imagesByKey["story-"+name]=image;
}
imagesByKey.city=storyScenes.golemArena;
function landscapeKey(id){
  if(cityScenes.includes(id))return id;
  if(regions[id]?.cache)return "moon";
  if(["garden","foundry","town"].includes(id))return id;
  if(["bank","reed","mirasaArena"].includes(id))return "sunset";
  if(["meadow1","meadow2","slimeArena","learnAttack"].includes(id))return "meadow";
  return "orchard";
}
function storyLandscape(){
  const scene=storyScenes[landscapeKey(roomId)];
  return scene?.naturalWidth ? scene : null;
}
// Split each platform into a left and right cap and a repeatable centre.
// The top of the grass, rather than its leaf tips, is the collision plane.
const storyTurf={brook:0,caps:5,meadow1:1,meadow2:3,slimeArena:3,reed:2,bank:3,mirasaArena:2,learnMove:0,learnAttack:1,learnCombat:5};
function drawStoryLedge(x,y,w,floating){
  if(room.theme==="city")return drawCityLedge(x,y,w,floating);
  const sheet=storyScenes.ledges;
  if(!sheet.naturalWidth||room.district||room.facility)return false;
  const row=room.cache?4:storyTurf[roomId]??0;
  const top=[97,293,492,679,875,1072][row];
  const h=floating?21:32, cap=Math.min(18,Math.round(w/4)),left=Math.round(x);
  const base=y-(floating?4:6);
  const draw=(sx,sw,dx,dw)=>ctx.drawImage(sheet,sx,top-32,sw,184,left+dx,base,dw,h);
  ctx.save();
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
  if(!floating){
    const fade=ctx.createLinearGradient(0,y+8,0,y+46);
    fade.addColorStop(0,row===4?"#383654":"#76503d");fade.addColorStop(1,"#2c2430");
    ctx.fillStyle=fade;ctx.fillRect(left,y+8,w,view.height+16);
  }
  // Only the terminal caps protrude beyond either end of a walkable area.
  draw(26,152,-3,cap+3);
  const width=w-cap*2, count=Math.max(1,Math.round(width/(floating?98:145)));
  for(let j=0;j<count;j++){
    const dx=cap+Math.round(width*j/count),end=cap+Math.round(width*(j+1)/count);
    if(left+end<0||left+dx>view.width)continue;
    draw(178,898,dx,end-dx+.25);
  }
  draw(1076,152,w-cap,cap+3);
  ctx.restore();return true;
}

function drawCityLedge(x,y,w,floating){
  const sheet=storyScenes.cityStone;
  const row=cityScenes.indexOf(roomId);
  if(row<0 || !sheet.naturalWidth)return false;
  const left=Math.round(x);
  const sy=(row*2+(floating?0:1))*80;
  // Keep the first opaque row right on y. Never move the stone lip above
  // the player's soles, including when the camera is between world pixels.
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  if(!floating){
    ctx.fillStyle=["#312a42","#302039","#1e1843","#2d1c32"][row];
    ctx.fillRect(left,y+31,w,view.height);
  }
  const blit=(sx,sw,dx,dw)=>{
    if(left+dx+dw>=0&&left+dx<=view.width)
      ctx.drawImage(sheet,sx,sy,sw,80,left+dx,y,dw,40);
  };
  const cap=Math.min(16,Math.floor(w/4)),span=w-cap*2;
  blit(0,32,0,cap);
  // Each full repeat has three carved emblems. Use a centred partial strip
  // for shorter spans so the diamonds remain the same size across ledges.
  const count=Math.max(1,Math.round(span/125));
  const sw=span/count<96?160:272;
  for(let i=0;i<count;i++){
    const dx=Math.round(span*i/count),end=Math.round(span*(i+1)/count);
    blit(sw===160?48:32,sw,cap+dx,end-dx);
  }
  blit(304,32,w-cap,cap);
  ctx.restore();
  return true;
}

// The guardian is built into the elevation. Cache its masonry at the same
// resolution as the playable stone ledges (two texels per world unit).
const fortressArt=new Map();
function citadelLayer(level){
  if(fortressArt.has(level))return fortressArt.get(level);
  const plate=document.createElement("canvas");
  plate.width=800;plate.height=480;
  const g=plate.getContext("2d");
  g.translate(400,480);
  let seed=16782;
  const roll=n=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>12)%n;
  const ink="#241a36",night="#33203c",grout="#492940",deep="#5d3752",stone="#835064",
    warm="#b86a66",rim="#ee9863",gold="#eeb15a",bronze="#944636",sun="#ffed9e";
  const lit=level!=="spent";
  function box(x,y,w,h,c){
    g.fillStyle=c;
    g.fillRect(Math.round(2*x),Math.round(2*y),Math.round(2*w),Math.round(2*h));
  }
  function stroke(x,y,u,v,c,w=1){
    const count=Math.max(1,2*Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y))));
    for(let i=0;i<=count;i++)box(x+(u-x)*i/count,y+(v-y)*i/count,w,w,c);
  }
  function lozenge(x,y,w,h,c){
    for(let v=-h;v<=h;v+=.5){
      const a=Math.round(w*2*(1-Math.abs(v/h)))/2;
      box(x-a,y+v,2*a+.5,.5,c);
    }
  }
  function circle(x,y,r,c){
    for(let v=-r;v<=r;v+=.5){
      const a=Math.round(Math.sqrt(r*r-v*v)*2)/2;
      box(x-a,y+v,2*a+.5,.5,c);
    }
  }
  function band(x,y,w){
    box(x-1,y-1,w+2,5,ink);box(x,y,w,3,deep);
    box(x,y,w,1,rim);box(x,y+1,w,1,warm);
    for(let u=5;u<w;u+=9)box(x+u,y,.5,2,grout);
  }
  function bricks(x,y,w,h){
    box(x-1,y-1,w+2,h+1,ink);box(x,y,w,h,grout);
    for(let i=0;i<h;i+=5){
      let left=0;
      while(left<w){
        const width=Math.min(w-left,8+roll(7));
        const shade=left/w;
        const colors=shade<.18?[warm,"#a75c60","#bf766c"]:shade>.76?
          [deep,"#623b58","#573455"]:[stone,"#8f5769","#955568","#754761"];
        const hh=Math.min(h-i,5)-.5;
        box(x+left,y+i,width-.5,hh,colors[roll(3)]);
        box(x+left,y+i,width-.5,.5,"#ffb5813d");
        if(width>4)box(x+left+1+roll(width-3),y+i+1,1,.5,"#3d243b4f");
        left+=width;
      }
    }
    box(x,y,.75,h,rim);box(x+w-2,y,2,h,night);
    box(x,y,w,3,"#35173466");
  }
  function lancet(x,y,h=13,w=3){
    const glass=lit?(h>16&&Math.round(Math.abs(x)/14)%3===0?"#b85643":"#ffad53"):grout;
    box(x-w-1,y-1,2*w+2,h+2,deep);
    for(let i=0;i<=w;i+=.5){
      const yy=y-w*1.6+i*1.6;
      box(x-i-.5,yy,.5,y+h-yy,rim);
      box(x+i,yy,.5,y+h-yy,night);
    }
    box(x-w+.5,y,2*w-1,h,ink);
    lozenge(x,y,w-.5,w*1.4,ink);
    box(x-w+1.5,y,2*w-3,h-1,glass);
    lozenge(x,y,w-1.5,w*.8,glass);
    if(lit)box(x-w+1.5,y+2,1,h-4,"#fff4af");
    if(w>3)box(x-.5,y+2,1,h-2,grout);
    if(h>16)box(x-w+1,y+6,2*w-2,1,grout);
    box(x-w,y+h,w*2,1,rim);
  }
  function roof(x,y,w,h,flag){
    for(let i=0;i<=h;i+=.5){
      const half=1+Math.floor((w-1)*(i/h)**1.3);
      const seam=i%4<1;
      box(x-half-1,y-h+i,half*2+2,.5,ink);
      box(x-half,y-h+i,half*2,.5,seam?"#30213e":"#493455");
      box(x-half,y-h+i,half*.67,.5,seam?"#50325a":"#765071");
      box(x+half*.62,y-h+i,half*.38,.5,seam?ink:"#342446");
      box(x-half,y-h+i,1,.5,gold);
      box(x+half-.5,y-h+i,.5,.5,bronze);
      if(half>6)box(x-half*.4,y-h+i,1,.5,seam?warm:"#ab6767");
    }
    band(x-w,y,w*2);
    box(x-1,y-h-8,2,10,bronze);box(x-.5,y-h-9,.5,12,sun);
    lozenge(x,y-h-7,1.5,3,gold);
    if(!flag)return;
    for(let u=1;u<26;u++){
      const v=Math.round(1.5*Math.sin(u*.28)),height=u<17?8:Math.max(1,9-(u-17)*.96);
      box(x+u,y-h-7+v,1,height+1,grout);
      box(x+u,y-h-7+v,1,height,u<9?"#b62848":u<17?"#711637":"#a22044");
      box(x+u,y-h-7+v,1,1,rim);
    }
  }
  function tower(x,y,w,h,flag=false){
    bricks(x-w,y,w*2,-y);
    for(let i=-1;i<=1;i++)lancet(x+i*w*.55,y+10,12);
    band(x-w-1,y+25,w*2+2);
    for(let i=-1;i<=1;i++)lancet(x+i*w*.55,y+36,20);
    roof(x,y,w+5,h,flag);
  }
  function parapet(x,y,w){
    for(let i=0;i<w-4;i+=10){
      box(x+i,y-6,7,7,ink);box(x+i+.5,y-5,5,6,stone);
      box(x+i,y-6,6.5,1,rim);box(x+i+.5,y-5,1,5,warm);
    }
    band(x-1,y,w+2);
    for(let i=0;i<w-4;i+=10){
      box(x+i+1,y+4,4,4,night);box(x+i+1,y+4,3,3,warm);
    }
  }
  function banner(x,y,h){
    box(x-9,y,18,2,ink);box(x-9,y,18,.5,gold);
    for(let i=-7;i<=7;i++){
      box(x+i,y+2,1,h-Math.abs(i),Math.abs(i)===6?gold:i<0?"#aa1d41":"#751939");
    }
    lozenge(x,y+13,4,9,gold);lozenge(x,y+13,3,7,grout);lozenge(x,y+13,1,4,sun);
  }
  function socket(x,y,r){
    circle(x,y,r+2,ink);circle(x,y,r+1,bronze);circle(x,y,r,gold);circle(x,y,r-1,night);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;lozenge(x+Math.cos(a)*r,y+Math.sin(a)*r,1,1.5,sun);
    }
    lozenge(x,y,r*.72,r-1,bronze);
    lozenge(x,y,r*.55,r-2,lit?(r>15?"#65f2e7":"#f48635"):deep);
    lozenge(x,y-1,r*.24,r*.5,lit?(r>15?"#efffff":"#fff5ba"):night);
  }
  // Narrow spires sit behind the great keep. Their ridges catch the sunset.
  for(const side of [-1,1]){
    tower(side*74,-143,12,29);
    tower(side*156,-96,11,23);
  }
  tower(0,-190,26,29,true);
  for(const side of [-1,1]){
    const x=side*48; tower(x,-159,15,31);
    banner(x,-128,37);
  }
  bricks(-114,-104,228,104);
  for(let i=-6;i<=6;i++)lancet(i*16,-88,22,4);
  parapet(-114,-104,228);
  bricks(-42,-130,84,130);
  for(let i=-3;i<=3;i++)lancet(i*11,-112,24,4);
  parapet(-42,-130,84);
  socket(0,-172,13);
  for(const side of [-1,1]){
    const x=side*118;
    bricks(x-20,-148,40,148);
    for(let i=-1;i<=1;i++)lancet(x+i*11,-104,23);
    banner(x,-109,34);
    bricks(x-24,-149,48,33);
    band(x-25,-117,50);
    for(let i=-1;i<=1;i+=2)lancet(x+i*16,-138,12);
    roof(x,-152,28,31,true);
    socket(x,-134,10);
  }
  bricks(-177,-68,354,68);
  for(let i=-12;i<=12;i++)lancet(i*14,-49,23,4);
  parapet(-177,-68,354);
  band(-179,-14,358);band(-181,-6,362);
  for(const side of [-1,1]){
    const x=side*166;
    bricks(x-16,-80,32,80);parapet(x-16,-80,32);banner(x,-69,45);band(x-17,-19,34);
    const u=side*63;
    tower(u,-100,15,27);
    band(u-17,-69,34);banner(u,-62,39);band(u-17,-19,34);
    banner(side*115,-56,36);
  }
  // The carved arch matches the 76-unit gate target. Gate stones and
  // portcullis remain visible after the ward shatters.
  bricks(-49,-81,98,81);
  parapet(-49,-81,98);
  for(const side of [-1,1]){
    const x=side*44;
    bricks(x-5,-83,10,83);band(x-6,-50,12);band(x-7,-11,14);
    roof(x,-84,9,24);
  }
  for(let r=43;r>=34;r--){
    const color=[ink,bronze,gold,deep,stone,warm,stone,gold,ink,night][43-r];
    circle(0,-36,r,color);box(-r,-36,2*r+.5,36,color);
  }
  for(let i=0;i<=16;i++){
    const a=Math.PI*i/16;
    stroke(37*Math.cos(a),-36-37*Math.sin(a),42*Math.cos(a),-36-42*Math.sin(a),grout);
  }
  for(let i=-6;i<=6;i++){
    const x=i*5,y=-36-Math.floor(Math.sqrt(33*33-x*x));
    box(x-2,y,4,-y,"#47223b");box(x-1.5,y,1,-y,"#603149");
  }
  for(const y of [-41,-15]){
    box(-33,y,66,4,ink);box(-33,y,66,1,bronze);
    for(let i=-5;i<=5;i++)box(i*6,y+1,1.5,1.5,gold);
  }
  socket(0,-84,11);
  for(let side of [-1,1]){
    for(let i=0;i<3;i++){
      const y=-58+i*8;
      stroke(16*side,y+11,31*side,y,bronze,3);
      stroke(16*side,y+11,31*side,y,gold);
    }
  }
  socket(0,-37,21);
  if(level!=="whole"){
    for(const side of [-1,1]){
      for(const [ax,ay] of [[52,-80],[130,-146],[33,-60]]){
        let u=side*ax,v=ay;
        for(let k=0;k<8;k++){
          const end=u+side*(k%2?-(2+roll(5)):3+roll(7));
          stroke(u,v,end,v+6,ink,1.5);
          if(lit)stroke(u,v,end,v+6,"#ffaa69",.5);
          u=end;v+=6;
        }
      }
    }
  }
  fortressArt.set(level,plate);
  return plate;
}
let fortressIcon;
function citadelPortrait(){
  return fortressIcon??=citadelLayer("whole").toDataURL();
}
function drawCitadel(m,x,y){
  const live=m?.hp>0;
  const damaged=live && m.hp<=m.type.hp*.4;
  ctx.save();
  ctx.translate(Math.round(x),Math.round(y));
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(citadelLayer(!live?"spent":damaged?"cracked":"whole"),-200,-240,400,240);
  if(live){
    const calm=typeof reducedFlash!=="undefined"&&reducedFlash.matches;
    const t=calm?0:time;
    function pulse(dx,dy,r,strength){
      const glow=ctx.createRadialGradient(dx,dy,0,dx,dy,r);
      glow.addColorStop(0,"#fffbe5");glow.addColorStop(.38,"#24edee");glow.addColorStop(1,"#018dcb00");
      ctx.globalAlpha=strength;ctx.fillStyle=glow;ctx.fillRect(dx-r,dy-r,2*r,2*r);
    }
    const bd=monsterBDPose(m);
    if(bd)ctx.drawImage(bdAtlas,bd.sx+40,bd.sy+33,112,112,-23,-60,46,46);
    pulse(0,-37,34,.28+.09*Math.sin(3*t));
    if(m.hurt>0)pulse(0,-37,51,(calm ? .23 : .82)*Math.min(1,m.hurt/.24));
    if(m.cast?.origins){
      const q=Math.max(0,Math.min(1,1-m.cast.left/m.cast.duration));
      for(const [dx,dy] of m.cast.origins){
        pulse(dx,dy,19+q*18,.45+q*.5);
        ctx.globalAlpha=.95;ctx.fillStyle="#fffacc";
        for(let i=0;i<7;i++){
          const a=i*2*Math.PI/7+t*1.8,r=10+11*(1-q);
          ctx.fillRect(Math.round(dx+r*Math.cos(a))-1,Math.round(dy+r*Math.sin(a))-1,2,2);
        }
      }
    }
  }
  ctx.restore();
}
