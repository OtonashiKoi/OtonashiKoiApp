// Otonashi Story battle type. Each row is a binary mask, read from the
// most significant bit. The baseline is row 9, with a two-pixel extrusion.
const battleType = (() => {
  const masks = {
    0:[30,63,115,99,99,99,99,103,126,60],
    1:[12,28,60,60,12,12,12,12,63,63],
    2:[62,127,99,3,7,30,60,112,127,127],
    3:[62,127,99,3,30,31,3,99,127,62],
    4:[14,30,30,54,102,102,127,127,6,6],
    5:[127,127,96,126,127,3,3,99,127,62],
    6:[30,62,112,96,126,127,99,99,127,62],
    7:[127,127,99,7,14,28,24,24,24,24],
    8:[62,127,99,99,62,127,99,99,127,62],
    9:[62,127,99,99,127,63,3,7,62,60],
    '+':[0,0,12,12,63,63,12,12,0,0],
    '−':[0,0,0,0,63,63,0,0,0,0],
    '✦':[8,8,28,62,127,62,28,8,8,0],
    M:[99,119,127,127,107,99,99,99,99,99],
    I:[15,15,6,6,6,6,6,6,15,15],
    S:[31,63,48,48,62,31,3,3,63,62],
    E:[63,63,48,48,62,62,48,48,63,63],
    X:[99,99,54,62,28,28,62,54,99,99],
    P:[62,63,51,51,63,62,48,48,48,48]
  };
  const inks = {
    normal:['#302037','#cd8444','#ffe3a0','#fffdf0'],
    critical:['#531735','#f5521b','#ffba19','#fff995'],
    combo:['#51142a','#e62c31','#ff7940','#ffe4a0'],
    loss:['#3c102b','#c50e45','#ff4351','#ffb6a4'],
    hp:['#113639','#0c966a','#54f797','#d8ffb3'],
    mp:['#151f4e','#2861e6','#42ccff','#e4ffff'],
    miss:['#252637','#67778d','#b2bdd1','#f0f3ff'],
    xp:['#102538','#42bfaf','#91ffe3','#eaffdb']
  };
  const glyphs=new Map(), sheets=new Map();
  const height=14;
  let width=0;
  for(const [char,rows] of Object.entries(masks)){
    const w=Math.max(...rows).toString(2).length;
    glyphs.set(char,{x:width,w,rows});
    width+=w+4;
  }
  // Skill and weapon inks are shared, immutable palette arrays. Cache only
  // one sheet per palette, never a new texture per damage roll.
  function sheet(ink){
    if(sheets.has(ink))return sheets.get(ink);
    const image=document.createElement('canvas');
    image.width=width;image.height=height;
    const g=image.getContext('2d');
    const [edge,shade,mid,light]=ink;
    for(const {x,w,rows} of glyphs.values()){
      const on=(i,j)=>i>=0 && i<w && (rows[j] & (1<<(w-1-i)));
      for(let j=0;j<10;j++)for(let i=0;i<w;i++)if(on(i,j)){
        g.fillStyle=edge;
        g.fillRect(x+i+1,j+1,3,4);
        g.fillRect(x+i+2,j+3,3,3);
      }
      for(let j=0;j<10;j++)for(let i=0;i<w;i++)if(on(i,j)){
        g.fillStyle=!on(i,j+1) ? shade : j<4 ? light : mid;
        g.fillRect(x+i+2,j+2,1,1);
        if(j<3 && !on(i-1,j)){g.fillStyle='#ffffff';g.fillRect(x+i+2,j+2,1,1);}
      }
    }
    sheets.set(ink,image);
    return image;
  }
  function measure(text){
    let w=2;
    for(const ch of text)w+=ch===' '?3:glyphs.get(ch).w+2;
    return w;
  }
  function paint(g,text,ink,x,y,scale){
    const image=sheet(ink);
    let cursor=0;
    for(const ch of text){
      if(ch===' '){cursor+=3;continue;}
      const glyph=glyphs.get(ch);
      const left=Math.round(cursor*scale),right=Math.round((cursor+glyph.w+4)*scale);
      g.drawImage(image,glyph.x,0,glyph.w+4,height,x+left,y,right-left,Math.round(height*scale));
      cursor+=glyph.w+2;
    }
  }
  function draw(text,ink,x,y,scale){
    const w=measure(text)*scale;
    if(x+w/2<0 || x-w/2>view.width)return;
    const left=clamp(x-w/2,0,Math.max(0,view.width-w));
    const top=Math.max(1-sceneOffsetY(),y-height*scale);
    // Snap at backing-store resolution so small glyphs stay sharp as the camera pans.
    ctx.save();
    ctx.scale(1/view.scale,1/view.scale);
    paint(ctx,text,ink,Math.round(left*view.scale),Math.round(top*view.scale),scale*view.scale);
    ctx.restore();
  }
  let lastGain=0;
  function experience(amount){
    if(amount===lastGain)return;
    lastGain=amount;
    const rail=document.getElementById('xp-gain');
    if(!rail)return;
    rail.hidden=!amount;
    if(!amount)return;
    const text='+'+amount+' EXP';
    rail.setAttribute('aria-label',text);
    rail.width=measure(text);rail.height=height;
    paint(rail.getContext('2d'),text,inks.xp,0,0,1);
  }
  return {inks,draw,experience};
})();
