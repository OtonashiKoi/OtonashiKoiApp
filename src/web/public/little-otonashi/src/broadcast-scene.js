// Read-only scene globals consumed by the same field, sprite and spell renderers as the game.
const rules=ParadiseRules;
const canvas=document.getElementById("arena"), ctx=canvas.getContext("2d");
const groundY=258, heroScale=.68, actorScale=.76, cam=0, p={};
const view={width:0,height:294,hudTop:294}, districtViews={}, regions={}, arenaBosses=new Set();
const imageAt=url=>{const image=new Image();image.src=url;return image;};
const imagesByKey={grove:imageAt("assets/world/grove-hd.webp"),plain:imageAt("assets/world/plain-hd.webp")};
const arrowId="field-arrow",catalog={items:{[arrowId]:{}}};
const enemyFrozen=m=>m.freeze>time;
let room,roomId,time=0,mobs=[];
function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),w,h);}
function poly(points,color){ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();}

// Boss arenas have no exit during the observed fight.
function playablePortals(){return frame?.won ? room.portals : [];}
