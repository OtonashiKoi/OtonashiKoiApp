// World-space chat. All gameplay metrics are independent of browser font widths.
// The bottom two patterns leave a 65-unit jump lane above a low command and
// a full standing lane beneath a high command. No text teleports at the edges.
const lessonRows = [
  ["みなさん、こんにちは！","先生きたー！","テストですか？","はい、元気です！","おはよう！","起立、礼！","宿題は？","聞いてください","すごい！","もう一度！","日本語で！","よくできました","ノート忘れた","お疲れさま！","８８８８８８","ｗｗｗｗｗ"],
  ["右？　左？","上を見て！","そっちじゃない","ちょっと待って","どこですか？","そこです！","空を飛べ！","速すぎる！","走れー！","うしろだよ！","負けないで！","こっちです！","ナイス！","天才かよ","８８８８８８","ｗｗｗｗｗ"]
];
const lessonTests = [
  {speed:204, times:[.97,1.96,3.02,4.05], low:[true,false,true,false], words:["起立！","着席！"]},
  {speed:234, times:[.90,1.79,2.72,3.59,4.49], low:[false,true,false,false,true], words:["上へ！","下へ！"]}
];
function lessonHazards(f){
  const t=f.duration-f.left, variant=f.variant&1, test=lessonTests[variant], rows=lessonRows[variant];
  const all=[];
  // Defer the front until it reaches the right edge. The visible queue on the
  // chalkboard gives even the rightmost player time to react before it arrives.
  for(let i=0;i<test.times.length;i++){
    const low=test.low[i], x=room.width+(test.times[i]-t)*test.speed;
    if(x>=room.width || x < -96)continue;
    const text=test.words[low?0:1];
    all.push({x,y:low?238:201,w:48,h:16,text,ink:low?0:1});
    if(!low)all.push({x:x+2,y:178,w:52,h:13,text:variant?"頭上注意":"静かに！",ink:1});
  }
  // The upper platforms get their own, staggered stream of short comments.
  for(let lane=0;lane<6;lane++){
    const speed=160+((lane*31+variant*17)%76), h=lane%2?12:14;
    const dx=(t-.35)*speed-(lane*57)%99, spacing=163+lane%3*15;
    for(let j=Math.max(0,Math.floor((dx-room.width-150)/spacing));j*spacing<dx;j++){
      const x=room.width-dx+j*spacing,text=rows[(lane*3+j*5)%rows.length],w=text.length*h;
      // Let the last word leave the board before the chalk fades.
      if(x+w>speed*(f.left-.16))break;
      if(x+w>0)all.push({x,y:52+lane*19,w,h,text,ink:2+(lane+j*3)%6});
    }
  }
  return all;
}
// VIEW
const lessonInks=["#ff957e","#72eaff","#fff7dc","#f8dc73","#9af1b8","#ffaad7","#b7ccff","#ffe9c1"];
const lessonFace='"Hiragino Sans","Yu Gothic","Noto Sans CJK JP","PingFang TC",sans-serif';
function lessonText(text,x,y,h,ink,width,edge=0){
  ctx.font=(edge?'800 ':'700 ')+h+'px '+lessonFace;
  ctx.textBaseline="middle";
  ctx.textAlign="center";
  if(edge){
    ctx.strokeStyle="#15192e";ctx.lineWidth=edge;ctx.lineJoin="round";
    ctx.strokeText(text,x,y,width);
  }
  ctx.fillStyle=ink;ctx.fillText(text,x,y,width);
}
function drawLessonBackdrop(m,f){
  const w=view.width,t=f.duration-f.left, top=-sceneOffsetY();
  const calm=reducedFlash.matches, variant=f.variant&1;
  ctx.save();
  ctx.globalAlpha=calm?1:clamp(Math.min(t,f.left)*4,0,1);
  const board=ctx.createLinearGradient(0,top,0,groundY);
  board.addColorStop(0,"#0c2730");board.addColorStop(.43,variant?"#293d56":"#21544b");board.addColorStop(1,"#112336");
  ctx.fillStyle=board;ctx.fillRect(0,top,w,groundY-top+10);
  // Weathered brass corners, wood moulding and a shallow chalk tray.
  for(const [y,c,h] of [[0,"#281b2c",9],[1,"#b26b45",5],[2,"#f3c687",1],[6,"#694234",1],[9,"#071927",3]]){
    rect(0,top+y,w,h,c);rect(0,groundY-y-h,w,h,c);
    rect(y,top,h,groundY-top,c);rect(w-y-h,top,h,groundY-top,c);
  }
  for(let i=0;i<6;i++){
    const x=Math.round(w*.72)+i*15;
    rect(x,groundY-12,12,3,lessonInks[i]);
  }
  for(const x of [18,w-18])for(const y of [top+18,groundY-18]){
    rect(x-6,y-1,13,3,"#e3ac55");rect(x-1,y-6,3,13,"#e3ac55");rect(x-2,y-2,5,5,"#fff1b9");
  }
  // A classroom clock; the second hand advances with the cast, not wall time.
  const clockX=Math.min(w-38,w*.77),clockY=top+39;
  if(w>520){
    ctx.save();ctx.translate(clockX,clockY);
    ctx.beginPath();ctx.arc(0,0,15,0,Math.PI*2);ctx.fillStyle="#eee2bf";ctx.fill();
    ctx.strokeStyle="#a7724e";ctx.lineWidth=2;ctx.stroke();
    for(let j=0;j<12;j++)rect(11.5*Math.cos(j*Math.PI/6)-.8,11.5*Math.sin(j*Math.PI/6)-.8,1.6,1.6,"#482f36");
    ctx.beginPath();ctx.moveTo(-6,3);ctx.lineTo(0,0);ctx.lineTo(0,-9);ctx.strokeStyle="#36314a";ctx.stroke();
    if(!calm)ctx.rotate(Math.PI*2*t/f.duration);
    rect(-.5,-10,1,12,"#c44348");rect(-1,-1,2,2,"#90253d");ctx.restore();
  }
  const alpha=ctx.globalAlpha;
  ctx.globalAlpha=alpha*.09;
  for(let j=0;j<42;j++){
    const x=(j*119)%(w-80)+12,y=(j*53)%209+15;
    for(let k=0;k<5;k++)rect(x+k*3,y+k*3,24+(j*7)%55,1,"#b0dccf");
  }
  // A five-point chalk star and a red teacher's spiral stamp.
  for(const side of [-1,1]){
    ctx.save();ctx.translate(w/2+side*Math.min(182,w*.29),118);ctx.rotate(side*.18);
    ctx.lineWidth=2;ctx.strokeStyle=side>0?"#ffbbaa":"#ffeea2";ctx.beginPath();
    for(let i=0;i<=140;i++){
      const a=i*.21,r=i*.35;
      if(side>0)ctx.lineTo(r*Math.cos(a),r*Math.sin(a));
      else if(i%28===0)ctx.lineTo(45*Math.sin(i/28*Math.PI*.8),-45*Math.cos(i/28*Math.PI*.8));
    }
    ctx.stroke();ctx.restore();
  }
  ctx.globalAlpha=alpha*.11;
  lessonText(variant?"上下左右":"あいうえお",w/2,112,49,"#f7ffeb",w*.57);
  if(!calm){
    ctx.globalAlpha=alpha*.34;
    for(let i=0;i<45;i++)rect(15+(i*137)%(w-30),groundY-14-(i*87+t*(5+i%8))%218,1,1,"#fff6c0");
  }
  ctx.restore();
}
function drawLessonFinale(m,f){
  const w=view.width,t=f.duration-f.left, v=f.variant&1, test=lessonTests[v];
  const mid=Math.round(w/2),y=Math.max(-14,48-sceneOffsetY()),calm=reducedFlash.matches;
  ctx.save();
  ctx.globalAlpha=calm?1:clamp(Math.min(t,f.left)*7,0,1);
  // The lesson cue stays below the boss meter, never on top of a platform.
  const width=Math.min(232,w-32),left=mid-width/2;
  ctx.save();
  // A larger HUD occupies more of the sky on very wide windows.
  ctx.translate(mid,Math.min(48,y));ctx.scale(1,y>15?.82:1);ctx.translate(-mid,-y);
  rect(left-3,y-9,width+6,38,"#694334");
  rect(left-2,y-12,width+4,43,"#b8834f");
  rect(left,y-11,width,43,"#0c2229");
  rect(left,y-12,width,1,"#f3cf82");rect(left,y+31,width,1,"#f3cf82");
  rect(left+2,y+31,(width-4)*f.left/f.duration,1,"#79fff2");
  for(const side of [-1,1]){
    const x=mid+side*(width/2-6);
    for(const cy of [y-6,y+25]){
      rect(x-1,cy-1,3,3,"#e6b865");rect(x,cy,1,1,"#fff9da");
    }
    const cx=mid+side*Math.min(83,width*.37);
    rect(cx-11,y,22,1,"#728b79");
    rect(cx-1,y-2,2,5,"#f9d980");rect(cx-2,y,4,1,"#fffeba");
  }
  lessonText(v?"第２課  ·  どっち？":"第１課  ·  ごあいさつ",mid,y,12,"#fff4cb",width-12);
  for(let i=0;i<2;i++){
    const x=mid+(i?1:-1)*width*.24;
    lessonText(test.words[i]+(i?"  地面":"  跳躍"),x,y+18,11,lessonInks[i],width*.42);
  }
  ctx.restore();
  const alpha=ctx.globalAlpha;
  for(const a of lessonHazards(f)){
    const x=Math.round(a.x-cam),cy=a.y+a.h/2;
    if(x+a.w<0||x>w)continue;
    ctx.globalAlpha=alpha*(a.ink>1?.9:1);
    if(a.ink<=1){
      rect(x,a.y,a.w,a.h,a.ink?"#153366e5":"#711f41e5");
      rect(x,a.y+a.h-1,a.w,1,lessonInks[a.ink]);
    }
    lessonText(a.text,x+a.w/2,cy,a.h,lessonInks[a.ink],a.w,2.2);
  }
  for(let j=0;j<test.times.length;j++){
    const lead=test.times[j]-t;
    if(lead<=0||lead>.73)continue;
    const low=test.low[j],x=room.width-cam-11,cy=low?246:208,ink=lessonInks[low?0:1];
    ctx.globalAlpha=alpha;
    lessonText(low?"↑":"↓",x,cy,17,ink,17,3);
    rect(x-8,cy+10,16*(1-lead/.73),2,ink);
  }
  ctx.restore();
}
