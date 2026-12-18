// Paint material colours once per decoded motion atlas. Keep the artist's pose,
// negative space and alpha exactly intact: contactRows reads the original image.
const storyMonsterSheet = (() => {
  const cache=new WeakMap(), portraits=new Map();
  function paint(source,id){
    const canvas=document.createElement("canvas");
    const w=canvas.width=source.naturalWidth,h=canvas.height=source.naturalHeight;
    const g=canvas.getContext("2d",{willReadFrequently:true});
    g.drawImage(source,0,0);
    const pixels=g.getImageData(0,0,w,h), rgba=pixels.data;
    if(id!==null)for(let frame=0;frame<4;frame++)contactRows(id,frame,pixels);
    // Preserve the original colours of the HUD portrait without requiring
    // another full-size sprite decode when the hunt reaches 150.
    if(id!==null){
      const portrait=document.createElement("canvas");
      portrait.width=156;portrait.height=124;
      portrait.getContext("2d").putImageData(pixels,-18,-24,18,24,156,124);
      portraits.set(id,portrait);
    }
    const raw=new Uint8ClampedArray(rgba), light=new Uint8Array(w*h);
    for(let j=0;j<light.length;j++){
      const i=j*4;
      if(raw[i+3])light[j]=(raw[i]*3+raw[i+1]*6+raw[i+2])*.1;
    }
    const offsets=[-1,1,-w,w];
    for(let y=0;y<h;y++){
      const localY=y%monsterCellHeight;
      for(let x=0;x<w;x++){
        const j=y*w+x,i=j*4;
        if(!raw[i+3])continue;
        const localX=x%monsterCellWidth;
        // Keep taps within one frame even for the widest swinging poses.
        const lum=light[j];
        let r=raw[i]*3,b=raw[i+2]*3,v=raw[i+1]*3,weight=3;
        let outline=false;
        for(let k=0;k<4;k++){
          if((k===0&&!localX)||(k===1&&localX===monsterCellWidth-1)||
             (k===2&&!localY)||(k===3&&localY===monsterCellHeight-1))continue;
          const n=j+offsets[k],q=n*4;
          if(raw[q+3]<80){outline=true;continue;}
          // Smooth noise inside flat paint without bleeding across eyes or ink.
          if(Math.abs(lum-light[n])>28 || Math.abs(raw[i]-raw[q])+Math.abs(raw[i+2]-raw[q+2])>72)continue;
          r+=raw[q];v+=raw[q+1];b+=raw[q+2];weight++;
        }
        r/=weight;v/=weight;b/=weight;
        // Upper-left key light and cool reflected light from the ground.
        // Use local material boundaries (including interior folds and seams).
        const up=localX>=3 && localY>=5 ? light[j-w*5-3] : lum;
        const down=localX<monsterCellWidth-3 && localY<monsterCellHeight-5 ? light[j+w*5+3] : lum;
        const ridge=Math.max(0,Math.min(1,(lum-up-16)/96));
        const bounce=Math.max(0,Math.min(1,(lum-down-24)/105));
        const plane=Math.min(1,Math.max(0,(monsterFoot-localY)/100));
        const tone=lum<60?0:lum<126?1:lum<197?2:3;
        const lift=plane*11-7;
        const shade=tone===0?0:tone===1?-4:tone===2?3:5;
        const spec=ridge*(tone===3?.35:.22), reflected=bounce*(1-plane*.5);
        const ink=outline?.62:lum<48?.38:0;
        // Warm aubergine linework with dark local colour retained for details.
        rgba[i]  =(r+(255-r)*spec+lift+shade+5)*(1-ink)+61*ink;
        rgba[i+1]=(v+(235-v)*spec+lift+shade+reflected*7)*(1-ink)+36*ink;
        rgba[i+2]=(b+(196-b)*spec+lift*.4+reflected*19+5)*(1-ink)+51*ink;
      }
    }
    g.putImageData(pixels,0,0);
    return canvas;
  }
  function resolve(id){
    const source=id===null?bdAtlas:monsterSheets.get(id);
    if(!source?.naturalWidth)return source;
    let sheet=cache.get(source);
    if(!sheet){
      try{sheet=paint(source,id);}
      catch(error){console.warn("怪物色階載入失敗",id,error);sheet=source;}
      cache.set(source,sheet);
    }
    return sheet;
  }
  // Start during script loading. Yield between atlases and finish before
  // play so an unseen monster never blocks movement on its first approach.
  const pending=[...monsterSheets.keys(),null];
  let complete;
  resolve.ready=new Promise(done=>{complete=done;});
  function warm(){
    const id=pending.shift();
    if(id===undefined)return complete();
    const source=id===null?bdAtlas:monsterSheets.get(id);
    source.decode().then(()=>resolve(id),()=>{}).finally(schedule);
  }
  function schedule(){
    if(!pending.length)return complete();
    if(typeof scheduler!=="undefined" && scheduler.yield)scheduler.yield().then(warm);
    else setTimeout(warm,0);
  }
  schedule();
  resolve.portrait=id=>portraits.get(id);
  return resolve;
})();
