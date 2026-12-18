let partyState={members:[],invites:[],capacity:4},partyExpiry;
function partyAction(action,details={}) {
  if(roomSocket?.readyState!==WebSocket.OPEN)return notice("請先登入並連接地圖");
  roomSocket.send(JSON.stringify({type:"party",action,...details}));
}
function partyChange(message) {
  const newInvite=message.invites.some(i=>!partyState.invites.some(old=>old.token===i.token));
  partyState=message;
  const badge=byId("partyBadge");
  badge.textContent=message.invites.length?"!":message.members.length||"";
  if(newInvite)notice(message.invites.at(-1).inviter+" 邀請你組隊");
  clearTimeout(partyExpiry);
  if(message.invites.length)partyExpiry=setTimeout(()=>partyAction("show"),Math.max(100,message.invites[0].expires-Date.now()+100));
  refreshPartyWindow();
}
function refreshPartyWindow() {
  const win=gameWindows.get("party");
  if(!win)return;
  const key=win.body.contains(document.activeElement)?document.activeElement.dataset.choice:null;
  win.render();
  if(key)Array.from(win.body.querySelectorAll("[data-choice]")).find(b=>b.dataset.choice===key)?.focus({preventScroll:true});
}
function drawParty(body,add,btn) {
  if(!rescueToken()){
    const login=add("a","登入音無樂園後組隊 ↗",body);login.href="/";login.target="_blank";login.rel="noopener";return;
  }
  if(roomSocket?.readyState!==WebSocket.OPEN){add("p","正在連接地圖…",body);return;}
  const {members,invites,capacity}=partyState;
  function portrait(row,template){
    if(!template)return;
    const face=add("img","",row);face.src=actorPortrait(template || "male");
    face.alt="";face.width=32;face.height=32;
  }
  const choice=(label,key,fn,row)=>{const button=btn(label,fn,row);button.dataset.choice=key;return button;};
  for(const inv of invites){
    const row=add("div","",body,"party-row");
    add("b",inv.inviter+" 的邀請",row);
    choice("加入",inv.token,()=>partyAction("accept",{token:inv.token}),row);
    choice("婉拒","no"+inv.token,()=>partyAction("decline",{token:inv.token}),row);
  }
  if(members.length){
    add("strong","隊員 "+members.length+"／"+capacity+" · 均分經驗",body);
    for(const member of members){
      const row=add("div","",body,"party-row");
      portrait(row,member.template);
      add("b",(member.leader?"♛ ":"")+member.name,row);
      add("small",member.room ? (regions[member.room.split("@")[0]]?.name||"在線") : "離線",row);
    }
    if(inTownHub())choice("離開隊伍","leave",()=>partyAction("leave"),body);
    if(cloudExpedition)choice("回城結算","return",openExpedition,body);
  }
  if(inTownHub() && (!members.length || (members.length<capacity && members.some(m=>m.self&&m.leader)))){
    add("strong","城鎮冒險者",body);choice("更新","refresh",()=>partyAction("show"),body);
    const options=(partyState.available||[]).filter(p=>!members.some(m=>m.key===p.key));
    if(!options.length)add("small","目前無人可邀請",body);
    for(const peer of options) {
      const row=add("div","",body,"party-row");portrait(row,peer.template);add("b",peer.name,row);
      choice("邀請",peer.key,()=>partyAction("invite",{key:peer.key}),row);
    }
  }
}
