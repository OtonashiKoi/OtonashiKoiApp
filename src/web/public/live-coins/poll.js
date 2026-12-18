"use strict";
(()=>{
  const params=new URLSearchParams(location.search);
  const get=id=>document.getElementById(id),ticket=get("ticket");
  let previous="";
  function render({live,open,question,options,votes}){
    const total=votes.reduce((sum,count)=>sum+count,0);
    ticket.hidden=!live || !question || (!open && !total);
    const signature=JSON.stringify([open,question,options,votes]);
    if(ticket.hidden || signature===previous)return;
    previous=signature;
    get("state").textContent=open?"投票中":"已停止收票";
    get("question").textContent=question;
    get("total").textContent="共 "+total+" 票";
    get("scores").replaceChildren(...options.map((option,index)=>{
      const row=document.createElement("li"),score=document.createElement("small"),bar=document.createElement("progress");
      const count=votes[index],percent=total?Math.round(count*100/total):0;
      score.textContent=count+" 票 · "+percent+"%";
      bar.max=total || 1;bar.value=count;bar.setAttribute("aria-hidden","true");
      row.append(document.createTextNode(option),score,bar);
      return row;
    }));
  }
  async function update(){
    try{
      const response=await fetch("/api/live-coins/activities/poll",{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(5500)});
      if(!response.ok)throw Error();
      render(await response.json());
    }catch{ticket.hidden=true;}
    setTimeout(update,2000);
  }
  if(params.get("preview")==="1"){
    const sample=params.getAll("option").slice(0,12);
    const options=sample.length>=2?sample:["推進主線","挑戰世界王","收集造型"];
    render({live:true,open:true,question:params.get("question") || "下一場要去哪裡？",options,votes:options.map((_,i)=>[7,4,2][i%3])});
  }else void update();
})();
