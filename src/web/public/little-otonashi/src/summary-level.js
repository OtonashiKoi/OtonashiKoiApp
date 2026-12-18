// The room and receipt use the same per-level result, independent of the
// number and timing of combat rolls, frames, and reconnects.
globalThis.summaryLevelKey=function summaryLevelKey(visit,slot,level){
  const input=visit+"|"+slot+"|"+level;
  let x=2166136261;
  for(let i=0;i<input.length;i++)x=Math.imul(x^input.charCodeAt(i),16777619);
  x=Math.imul(x^(x>>>16),0x85ebca6b);
  x=Math.imul(x^(x>>>13),0xc2b2ae35);
  return ["str","agi","vit","int","dex","luk"][((x^(x>>>16))>>>0)%6];
};
