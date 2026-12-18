// Selection belongs to a service tab in one window. An inventory refresh may
// reorder the entries, but should never silently move a purchase to another ID.
function serviceDesk(ui,state,key,entries,detail,empty="目前沒有項目",options={}){
  const {body,add,btn,showPanel}=ui;
  const shell=add("section","",body,"trial-desk service-desk");
  shell.dataset.service=key;
  if(!entries.length){
    const panel=add("article","",shell,"trial-detail service-empty");
    journalImage(ui,panel,"assets/world/hud-bag.webp");
    add("strong",empty,panel);
    return shell;
  }
  const size=options.pageSize||9;
  const memory=state.serviceSelection??=new Map();
  const selectedId=memory.get(key)??options.selectedId;
  const index=Math.max(0,entries.findIndex(entry=>entry.id===selectedId));
  const selected=entries[index], page=Math.floor(index/size), pages=Math.ceil(entries.length/size);
  memory.set(key,selected.id);
  const shelf=add("div","",shell,"service-shelf");
  const grid=add("div","",shelf,"trial-grid");
  function choose(entry,focus){
    memory.set(key,entry.id);
    showPanel();
    const next=Array.from(body.querySelectorAll(".service-desk")).find(el=>el.dataset.service===key);
    const button=next?.querySelector(focus+":not(:disabled)")||next?.querySelector('.trial-grid [aria-pressed=true]');
    button?.focus({preventScroll:true});
  }
  for(const entry of entries.slice(page*size,(page+1)*size)){
    const tile=btn("",()=>choose(entry,'.trial-grid [aria-pressed=true]'),grid);
    tile.dataset.entry=entry.id;
    const item=catalog.items[entry.id];
    if(item?.enchantments?.length)tile.dataset.quality=String(equipmentQuality(item));
    tile.dataset.status=entry.status||"";
    tile.title=[entry.title,entry.status].filter(Boolean).join(" · ");
    tile.setAttribute("aria-pressed",String(entry===selected));
    const image=journalImage(ui,tile,entry.icon||"assets/world/hud-bag.webp");
    image.onerror=()=>{image.onerror=null;image.src="assets/world/hud-bag.webp";};
    add("strong",entry.title,tile);
    if(entry.status!=null)add("small",String(entry.status),tile);
  }
  if(pages>1){
    const nav=add("div","",shelf,"quest-pages");
    function arrow(direction,label){
      const name=direction<0?"prev":"next";
      const target=entries[(page+direction)*size];
      const b=btn(direction<0?"‹":"›",()=>choose(target,"."+name),nav,name);
      b.setAttribute("aria-label",label);
      b.disabled=!target;
    }
    arrow(-1,"上一頁");
    add("strong",(page+1)+" / "+pages,nav);
    arrow(1,"下一頁");
  }
  const panel=add("article","",shell,"trial-detail");
  panel.setAttribute("aria-label",selected.title);
  detail(panel,selected);
  return shell;
}
