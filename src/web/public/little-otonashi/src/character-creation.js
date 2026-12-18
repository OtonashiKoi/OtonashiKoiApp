const slotJobs={
  swordsman:"劍士",warrior:"戰士",dwarf_warrior:"矮人戰士",rogue:"盜賊",mage:"法師",healer:"治療師",archer:"弓箭手",tactician:"軍師",bard:"詩人",barrier_mage:"結界師",gambler:"賭徒",
  holyblade:"聖劍士",berserker:"狂戰士",dwarflord:"矮人戰士長",shadowdancer:"影舞者",elementalist:"元素師",spiritmaster:"聖靈師",sniper:"神射手",sage:"兵聖",minstrel:"吟遊詩人",sanctum:"聖域師",dicegod:"賭神"
};
function chooseSlot(slots,limit) {
  const grid=document.getElementById("character-slots");
  grid.replaceChildren();grid.hidden=false;
  const used=slots.filter(s=>s.character).length;
  const headline=document.createElement("div");headline.className="slot-count";
  headline.textContent="已建立 "+used+"  ·  可新增 "+slots.filter(s=>!s.locked&&!s.character).length;
  headline.title="一般 2 格 · 鯉民 3 格 · 鯉長 5 格 · 鯉市長 9 格";
  if(used>limit)headline.textContent+="  ·  已有角色皆可遊玩";
  grid.append(headline);
  return new Promise(resolve=>{
    for(const slot of slots){
      const button=document.createElement("button");
      button.type="button";button.className="character-slot";button.dataset.slot=slot.slot;
      button.disabled=!!slot.locked;
      const name=document.createElement("strong"),detail=document.createElement("span");
      if(slot.character){
        const portrait=document.querySelector('#new-character input[value="'+slot.character.template+'"] + span img').cloneNode();
        button.append(portrait);name.textContent=slot.character.name;const job=slotJobs[slot.job?.replace(/^job_|(?:_t2)?_v1$/g,"")];
        detail.textContent="Lv."+slot.level+" · "+(job||"初心者");
      }else{
        const symbol=document.createElement("b");symbol.className="slot-symbol";symbol.textContent=slot.locked?"":"+";if(slot.locked)symbol.classList.add("slot-lock");
        symbol.setAttribute("aria-hidden","true");button.append(symbol);
        name.textContent="角色欄 "+slot.slot;detail.textContent=slot.locked?(slot.required||"未開放"):"建立角色";
      }
      button.append(name,detail);grid.append(button);
      button.onclick=()=>{grid.hidden=true;resolve(slot);};
    }
    grid.querySelector("button:enabled")?.focus();creatorPad(grid);
  });
}
function createAdventurer(identity, previous, submit) {
  const form=document.getElementById("new-character");
  const nameBox=form.elements.characterName;
  const choices=form.querySelectorAll("input[name=template]");
  form.hidden=false;
  feedback.textContent="";
  // Keep every portrait available to chooseSlot for returning players.
  const template="female";
  for(const choice of choices){
    choice.disabled=choice.value!==template;
    choice.closest("label").hidden=choice.disabled;
    choice.checked=!choice.disabled;
  }
  nameBox.value=previous?.name && previous.name!=="小音無" ? previous.name : "";
  nameBox.focus();
  creatorPad(form);
  return new Promise(resolve=>{
    form.onsubmit=async event=>{
      event.preventDefault();
      const button=form.querySelector("button");
      if(button.disabled)return;
      const name=nameBox.value.normalize("NFKC").trim();
      if(!/^(?=.*[\p{L}\p{N}])[\p{L}\p{M}\p{N}･・·_-]{1,12}$/u.test(name) || (!identity.mayUseOtonashi && name==="小音無")){
        feedback.textContent="請輸入 1～12 字的角色名字，小音無為 GM 保留名稱";nameBox.focus();return;
      }
      button.disabled=true;feedback.textContent="";
      try{
        const profile=(await submit({op:"createCharacter",name,template})).character;
        form.hidden=true;form.onsubmit=null;resolve(profile);
      }catch(e){feedback.textContent=e.message;}
      finally{button.disabled=false;}
    };
  });
}

// The game input loop starts after creation. Allow selection on the same pad here.
function creatorPad(form) {
  let previous=[];
  function poll(){
    if(form.hidden || cloudHalted)return;
    const pad=Array.from(navigator.getGamepads?.() || []).find(Boolean);
    if(pad){
      const keys=[pad.buttons[14]?.pressed || pad.axes[0]<-.6,pad.buttons[15]?.pressed || pad.axes[0]>.6,
        pad.buttons[12]?.pressed || pad.axes[1]<-.6,pad.buttons[13]?.pressed || pad.axes[1]>.6,pad.buttons[0]?.pressed];
      if(form.id==="character-slots"){
        const choices=[...form.querySelectorAll("button:enabled")];
        const index=choices.indexOf(document.activeElement);
        if(choices.length)for(const [key,delta] of [-1,1,-3,3].entries()){
          if(keys[key]&&!previous[key])choices[(Math.max(index,0)+delta+choices.length*3)%choices.length].focus();
        }
        if(keys[4]&&!previous[4]&&choices.includes(document.activeElement))document.activeElement.click();
        previous=keys;requestAnimationFrame(poll);return;
      }
      const options=[...form.querySelectorAll("input[type=radio]:enabled")];
      const group=[options.find(x=>x.checked),form.elements.characterName,form.querySelector("button")];
      for(let i=0;i<4;i++)if(keys[i]&&!previous[i]){
        if(i<2){
          const n=options.indexOf(group[0]),choice=options[(n+(i===0?-1:1)+options.length)%options.length];
          choice.checked=true;choice.focus();
        }else{
          const n=Math.max(0,group.indexOf(document.activeElement));
          group[(n+(i===2?2:1))%3].focus();
        }
      }
      if(keys[4]&&!previous[4]){
        if(document.activeElement===group[2])form.requestSubmit();
        else form.elements.characterName.focus();
      }
      previous=keys;
    }
    requestAnimationFrame(poll);
  }
  requestAnimationFrame(poll);
}
