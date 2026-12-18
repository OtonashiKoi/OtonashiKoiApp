// Hunt slots belong to one frozen, server-issued roster. Never look up an
// account supplied by the helper or charge stock until every check succeeds.
const items={small:"12bfb110-6489-4784-8537-f3f496759f8f",large:"c4794326-ced1-4efe-983d-17c14ee2f2f8"};
const spirit="job_spiritmaster_t2_v1";
const present=u=>u?.active && !u.away && !u.left && !u.s.guest;
const remaining=(u,kind)=>Math.max(0,(u.s.revives?.[kind]||0)-(u.spent[items[kind]]||0));
const ready=u=>u.spiritReady??u.s.spiritReady??0;
const position=u=>({id:u.i,name:u.s.name,x:u.x,y:u.y});

export function expeditionAid(u,b,people,tick,events){
  if(b?.type!=="aid" || !present(u) || !(u.hp>0) || people[u.i]!==u)return false;
  const method=b.kind,now=u.started+tick*100;
  if(method==="recall"){
    if(u.s.badge!==spirit || !ready(u) || !(now>=ready(u)))return false;
    u.spiritReady=0;
    events.push({kind:"recall",to:u.character});
    return true;
  }
  if(!Number.isInteger(b.id))return false;
  const target=people[b.id];
  if(!present(target) || target===u || target.hp!==0 ||
     !(Math.abs(target.x-u.x)<=32 && Math.abs(target.y-u.y)<=24))return false;
  if(method==="spirit"){
    if(u.s.badge!==spirit || ready(u) || !Number.isSafeInteger(now))return false;
    u.spiritReady=now+60000;
  }else{
    if(typeof method!=="string" || !Object.hasOwn(items,method) || !(remaining(u,method)>=1))return false;
    const id=items[method];
    u.spent[id]=(u.spent[id]||0)+1;
  }
  const pct=method==="large"?70:30;
  target.hp=Math.max(1,Math.ceil(target.s.maxHp*pct/100));
  target.safe=Math.max(target.safe||0,tick+12);
  target.rest=target.lastPose=tick;
  target.history=[];
  events.push({kind:"rescue",method,pct,from:u.character,name:u.s.name,x:u.x,y:u.y,
    target:target.i,tx:target.x,ty:target.y,victim:target.s.name});
  return true;
}

export function aidFrame(u,people,tick){
  const others=people.filter(v=>v!==u && present(v));
  return {
    tick,spiritReady:ready(u),small:remaining(u,"small"),large:remaining(u,"large"),
    self:u.hp===0?position(u):null,canWait:present(u)&&others.some(v=>v.hp>0),
    graves:present(u)?others.filter(v=>v.hp===0).map(position):[]
  };
}
