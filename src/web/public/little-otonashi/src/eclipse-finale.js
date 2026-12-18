// All distances are world units. The same rectangles drive the warning,
// live art and room authority. End each pulse before starting the next cue.
function eclipseScore(f) {
  const t=f.duration-f.left;
  if (f.variant===1) {
    const tide=t<4.15;
    return tide
      ? {kind:"tide",cue:0,start:2.95,end:4.15,boxes:[{x:0,y:groundY-19,w:room.width,h:19}]}
      : {kind:"sky",cue:4.15,start:5.95,end:6.95,boxes:[{x:0,y:0,w:room.width,h:groundY-42}]};
  }
  const beat=clamp(Math.floor((t-.53+1e-8)/1.6),0,3);
  const start=1.70+beat*1.60, boxes=[];
  for(let x=room.width/2+(beat%2)*70-420;x<room.width+40;x+=140){
    if(x+40>0)boxes.push({x:x-40,y:0,w:80,h:groundY});
  }
  return {kind:"spear",beat,cue:beat===0?0:start-1.17,start,end:start+.43,boxes};
}
function eclipseHazards(f) {
  const t=f.duration-f.left,s=eclipseScore(f);
  return t+1e-8>=s.start && t+1e-8<s.end ? s.boxes : [];
}
// VIEW
function eclipseOpacity(f){
  return clamp(Math.min((f.duration-f.left)/.56,f.left/.60),0,1);
}
function eclipseCorona(x,y,r,phase,teeth){
  ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.rotate(phase);
  for(let i=0;i<teeth;i++){
    ctx.rotate(2*Math.PI/teeth);
    const h=i%3===0?10:4;
    poly([[-2,-r],[0,-r-h],[2,-r]],i%3===0?"#fff2ae":"#f89760");
    if (i%3===0)linePath([[-3,-r-5],[0,-r-13],[3,-r-5],[0,-r-1],[-3,-r-5]],"#ffb36b",.85);
  }
  ellipseLine(0,0,r,r,"#ffdf82",1.1);
  ellipseLine(0,0,r-3,r-3,"#ed7759",.75);
  ctx.restore();
}
let eclipseOutline;
function eclipseRim(){
  if(eclipseOutline)return eclipseOutline;
  // Both damaged and intact walls share the same silhouette.
  const art=citadelLayer("whole"),plate=document.createElement("canvas");
  plate.width=art.width;plate.height=art.height;
  const g=plate.getContext("2d");
  g.drawImage(art,0,0);
  g.globalCompositeOperation="source-in";
  g.fillStyle="#ffbd47";g.fillRect(0,0,art.width,art.height);
  eclipseOutline=plate;
  return plate;
}
function drawEclipseBackdrop(m,f){
  const t=f.duration-f.left, still=reducedFlash.matches, age=still?0:t;
  const width=view.width, mid=room.width/2-cam;
  ctx.save();ctx.globalAlpha=eclipseOpacity(f);
  const sky=ctx.createLinearGradient(0,-14,0,groundY);
  sky.addColorStop(0,"#0c0923");sky.addColorStop(.39,"#34204e");sky.addColorStop(.71,"#9f2952");sky.addColorStop(1,"#ff8954");
  rect(0,-256,width,groundY+256,sky);
  for(let j=0;j<180;j++){
    const x=(j*179.7)%width, y=(j*43.7)%313-127;
    if(j%13===0)glint(x,y,2.4+Math.sin(age*2+j)*.8,"#ffe7ac");
    else rect(x,y,1,1,j%3===1?"#ffb076":"#936096");
  }
  // The celestial disc remains in the sky as the camera follows the player.
  const x=width*.79,y=55,r=39;
  const light=ctx.createRadialGradient(x,y,24,x,y,108);
  light.addColorStop(0,"#ffce62");light.addColorStop(.24,"#ff4f22");light.addColorStop(.62,"#cb15476b");light.addColorStop(1,"#db214000");
  rect(x-110,y-110,220,220,light);
  eclipseCorona(x,y,r+11,age*.15,36);
  ellipseLine(x,y,r+1,r+1,"#fff5ba",2);
  ctx.fillStyle="#ff4739";ctx.fill();
  const slide=still?0:1-clamp(t/.9,0,1);
  const core=ctx.createRadialGradient(x,y,0,x,y,r);
  core.addColorStop(0,"#100d29");core.addColorStop(.78,"#28102f");core.addColorStop(1,"#631538");
  ctx.beginPath();ctx.arc(x-4-slide*36,y-3,r-.5,0,Math.PI*2);
  ctx.fillStyle=core;ctx.fill();
  glint(x+28,y+29,9,"#fffacc");
  for(let j=0;j<24;j++){
    const u=(j*83+age*4)%(width+169)-112,v=92+(j*47)%98;
    rect(u,v,49+j%7*9,1,"#ff846060");rect(u+9,v+2,30+j%8*8,2,"#872447aa");
  }
  for(let i=0;i<2;i++){
    const shade=i?"#231733":"#541d44";
    for(let j=-2;j*30<width+50;j++){
      const u=j*30+i*13,v=groundY-66+Math.floor(Math.sin(j*47+i)*23)+i*31;
      rect(u,v,31,groundY-v,shade);rect(u+4,v-18,13,22,shade);
      poly([[u+2,v-18],[u+10,v-38],[u+19,v-18]],shade);
      rect(u+9,v-12,2,6,"#ed8267");
      for(let w=1;w<30;w+=7)rect(u+w,v-4,4,4,shade);
    }
  }
  // A gilded rim traces the cached castle plate, including its spires.
  const layer=eclipseRim();
  ctx.globalCompositeOperation="lighter";
  for(const dx of [-1.5,1.5])ctx.drawImage(layer,Math.round(mid)-200+dx,groundY-242,400,240);
  ctx.restore();
}
function eclipseBarrage(box,t,active,progress){
  const x=box.x-cam,w=box.w,c=x+w/2;
  if(x>view.width || x+w<0)return;
  ctx.save();
  const column=ctx.createLinearGradient(x,0,x+w,0);
  if(active){
    column.addColorStop(0,"#ff573e99");column.addColorStop(.27,"#ff702fda");
    column.addColorStop(.5,"#ffe4a8");column.addColorStop(.73,"#ff702fda");column.addColorStop(1,"#ff573e99");
  }else{
    column.addColorStop(0,"#ff38547d");column.addColorStop(.5,"#da093438");column.addColorStop(1,"#ff38547d");
  }
  rect(x,box.y-160,w,box.h+160,column);
  for(const side of [-1,1]){
    const edge=c+side*(w/2-1);
    rect(edge,-160,1,groundY+160,active?"#ffffb8":"#ff7a53");
    for(let j=0;j<9;j++){
      const u=c+side*(5+13*j%31),v=(j*49+t*(active?256:64))%groundY;
      rect(u,v,active?2:1,active?19:5,active?"#fff9b5":"#ff8a62");
    }
  }
  if(active){
    rect(c-3,-160,6,groundY+160,"#fffdce");
    for(let j=-4;j<=4;j++){
      const u=c+j*8;
      poly([[u-5,groundY],[u-7*Math.sign(j),groundY-19-14*Math.cos(t*12+j)],[u+5,groundY]],"#ffea95");
      glint(u,groundY-16-22*Math.cos(t*3+j),4,"#fff6c4");
    }
  }else{
    const tip=74+98*progress*progress;
    linePath([[c-21,tip-45],[c,tip-22],[c+21,tip-45]],"#ffb25f",3);
    poly([[c-8,tip-56],[c,tip-65],[c+8,tip-56],[c+4,tip-13],[c,tip],[c-4,tip-13]],"#7b0f30");
    poly([[c,tip-63],[c+6,tip-54],[c,tip-1],[c-6,tip-54]],"#ffd37b");
    poly([[c,tip-63],[c+6,tip-54],[c,tip-1]],"#ff633b");
    eclipseCorona(c,tip-53,13,t*.65,12);
    rect(x,groundY-4,w,4,"#ac113a");rect(x,groundY-4,w,1,"#ffdc8d");
    for(const [left,y,size] of room.ledges){
      const a=Math.max(left-cam,x),b=Math.min(left+size-cam,x+w);
      if(b>a)rect(a,y-3,b-a,3,"#ff7047");
    }
  }
  ctx.restore();
}
function eclipseTide(box,t,active,progress,tide){
  const edge=tide?box.y:box.y+box.h,width=view.width;
  const ink=ctx.createLinearGradient(0,box.y,0,box.y+box.h);
  ink.addColorStop(0,tide?"#ffca57":"#551756a8");
  ink.addColorStop(1,tide?"#b01436":"#f54950aa");
  ctx.save();ctx.globalAlpha*=active?1:.37;
  const skyReach=tide?0:160;
  rect(box.x-cam,box.y-skyReach,box.w,box.h+skyReach,ink);ctx.restore();
  for(let u=0;u<room.width;u+=6){
    const x=u-cam,v=Math.sin(t*5+u*.16)+Math.cos(u*4.26+t*2);
    if(x< -6||x>width)continue;
    if(tide){
      const height=active?15+v*2:3+progress*6+v;
      rect(x,groundY-height,6,height,"#fa4b2f");
      rect(x,groundY-height,6,3,"#ffce5b");
    }else if(active){
      rect(x,edge-25+v*6,6,25-v*6,"#ff8843cc");
      rect(x,edge-9+v*4,6,9-v*4,"#ffe98f");
    }
    if(u%18===0){
      const dy=(u*7+t*144)%(tide?18:180);
      glint(x,edge+(tide?dy:-dy),3,"#fff48d");
      if(!tide){
        rect(x,edge-dy-29,1.5,28,"#ff9461");
        if(active)poly([[x-3,edge-dy-4],[x,edge-dy-38],[x+3,edge-dy-4],[x,edge-dy+2]],"#ffdb85");
      }
    }
  }
  rect(-cam,edge,room.width,1.5,"#ffb761");
  if(tide){
    for(const [left,y,w] of room.ledges){
      rect(left-cam,y-3,w,3,"#67ffeb");
      const x=left+w/2-cam,v=y-14+2*Math.sin(t*4);
      linePath([[x-7,v+5],[x,v],[x+7,v+5]],"#164c58",5);
      linePath([[x-7,v+5],[x,v],[x+7,v+5]],"#a2fff5",2.5);
    }
  }else{
    rect(-cam,groundY-3,room.width,3,"#83fff0");
    for(let i=35;i<room.width;i+=75){
      const x=i-cam,v=groundY-14+2*Math.sin(t*4);
      linePath([[x-6,v-4],[x,v+2],[x+6,v-4]],"#143e4b",5);
      linePath([[x-6,v-4],[x,v+2],[x+6,v-4]],"#adfff4",2);
    }
  }
}
function drawEclipseFinale(m,f){
  const t=f.duration-f.left,s=eclipseScore(f),fade=eclipseOpacity(f);
  const age=reducedFlash.matches?0:t,progress=clamp((t-s.cue)/(s.start-s.cue),0,1);
  const live=eclipseHazards(f),active=live.length>0,columns=s.kind==="spear";
  ctx.save();ctx.globalAlpha=fade;
  const veil=ctx.createLinearGradient(0,18,0,groundY);
  veil.addColorStop(0,"#16093300");veil.addColorStop(.43,"#1b0a3460");veil.addColorStop(1,"#1b0a3490");
  rect(0,0,view.width,groundY,veil);
  for(let j=0;j<66;j++){
    const x=(j*51.3)%view.width,y=groundY-(j*87.9+age*(9+j%14))%groundY;
    rect(x,y,1,2,"#ffb056");
  }
  if(t<s.end){
    for(const b of active?live:s.boxes){
      if(columns)eclipseBarrage(b,age,active,progress);
      else eclipseTide(b,age,active,progress,s.kind==="tide");
    }
    const name=columns?"赤月王裁":s.kind==="tide"?"熔獄潮汐 · 上平台":"熔獄潮汐 · 回地面";
    const x=view.width*.5,y=47,w=columns?44:66;
    poly([[x-w-6,y],[x-w,y-10],[x+w,y-10],[x+w+6,y],[x+w,y+10],[x-w,y+10]],"#1f0d2bf0");
    rect(x-w,y-10,2*w,1,"#f39957");rect(x-w,y+9,2*w,1,"#c45b49");
    rect(x-w,y+9,2*w*progress,1,"#fff5bb");
    for(const side of [-1,1])glint(x+w*side,y,5,"#ffdf8e");
    caption(name,x,y+6,"#ffe08d",10);
  }
  ctx.restore();
}
