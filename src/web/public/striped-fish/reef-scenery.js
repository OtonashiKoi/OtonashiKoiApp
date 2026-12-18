"use strict";

// Camera distances are in world pixels. Adjacent chunks share their shoreline endpoints.
function createReefScenery(water) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const seed = Math.floor(Math.random() * 0x7fffffff);
  function noise(cell, salt) {
    let n = Math.imul(cell ^ seed ^ salt, 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  const layers = [
    {name:"distant", spacing:720, speed:1.35, floor:82},
    {name:"horizon", spacing:480, speed:2.7, floor:54},
    {name:"middle", spacing:340, speed:9, floor:21, size:93},
    {name:"near", spacing:510, speed:23, floor:11, size:150},
    {name:"grass", spacing:1260, speed:48, size:247}
  ];
  function shelf(chunk,cell,layer){
    const rock=document.createElement("b");
    rock.className="reef-shelf";
    rock.style.height=layer.floor+"%";
    const points=[];
    for(let step=0;step<=12;step++){
      const pos=cell*12+step;
      const y=27+17*Math.sin(pos*.52+seed%99)+10*Math.sin(pos*1.25)+16*noise(pos,layer.spacing);
      points.push((100*step/12)+"% "+y.toFixed(2)+"%");
    }
    rock.style.clipPath="polygon("+points.join(",")+",100% 100%,0 100%)";
    chunk.append(rock);
  }
  function plant(chunk,tile,x,width,bottom,mirror,ceiling=false){
    const sprite=document.createElement("i");
    sprite.className=ceiling?"reef-plant ceiling":"reef-plant";
    sprite.style.backgroundPosition=(tile%3*50)+"% "+Math.floor(tile/3)*100+"%";
    sprite.style.left=x+"px";
    sprite.style.width="min("+width.toFixed(1)+"px,"+(width*.45).toFixed(1)+"vh)";
    sprite.style[ceiling?"top":"bottom"]=bottom+"%";
    sprite.style.setProperty("--mirror",mirror?-1:1);
    chunk.append(sprite);
  }
  function build(cell,layer){
    const chunk=document.createElement("div"), salt=layer.spacing;
    chunk.className="reef-chunk";
    chunk.style.width=layer.spacing+"px";
    const r=n=>noise(cell,salt+n);
    if(layer.floor)shelf(chunk,cell,layer);
    if(!layer.size)return chunk;
    if(layer.name==="grass"){
      // Sparse outcrops at different heights leave open stretches between passes.
      plant(chunk,4+Math.floor(r(1)*2),salt*(.04+r(2)*.22),layer.size*(.62+r(3)*.27),-18,r(4)>.5,true);
      plant(chunk,4+Math.floor(r(5)*2),salt*(.52+r(6)*.29),layer.size*(.75+r(7)*.35),-18,r(8)>.5);
      return chunk;
    }
    const x=salt*(.05+r(0)*.40),width=layer.size*(.79+r(1)*.43);
    const parity=((cell%2)+2)%2;
    const main=parity+2*Math.floor(r(2)*2);
    const base=layer.floor*(.39+r(3)*.16)-2;
    if(r(4)>.25)plant(chunk,(main+1+Math.floor(r(5)*3))%4,x+width*.55,width*.67,base+1,r(6)>.5);
    plant(chunk,main,x,width,base,r(7)>.5);
    if(r(8)>.53)plant(chunk,4+parity,x-width*.25,width*.64,base-1,r(9)>.5);
    return chunk;
  }

  for(const layer of layers){
    layer.root=document.createElement("div");
    layer.root.className="reef-scenery "+layer.name;
    layer.root.setAttribute("aria-hidden","true");
    layer.cells=new Map();
    water.append(layer.root);
  }
  water.dataset.reef="";
  return metres=>{
    const width=water.clientWidth;
    for(const layer of layers){
      const offset=reduced.matches?0:metres*layer.speed;
      const origin=Math.floor(offset/layer.spacing);
      const last=origin+Math.ceil(width/layer.spacing)+1;
      if(origin!==layer.origin || last!==layer.last){
        for(const [cell,node] of layer.cells)if(cell<origin-1 || cell>last){node.remove();layer.cells.delete(cell);}
        for(let cell=origin-1;cell<=last;cell++){
          let node=layer.cells.get(cell);
          if(!node){node=build(cell,layer);layer.root.append(node);layer.cells.set(cell,node);}
          node.style.left=(cell-origin)*layer.spacing+"px";
        }
        layer.origin=origin;layer.last=last;
      }
      layer.root.style.transform="translateX("+(-(offset-origin*layer.spacing))+"px)";
    }
  };
}
