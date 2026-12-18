"use strict";
(()=>{
  const get=id=>document.getElementById(id),form=get("login"),board=get("board"),logout=get("logout"),list=get("list"),status=get("status");
  let revision=0,timer,loggingIn=false;
  function lock(message){
    board.hidden=true;list.replaceChildren();get("purpose").textContent="";get("counts").textContent="";get("state").textContent="";
    logout.hidden=true;const first=form.hidden;form.hidden=false;status.textContent=message;
    if(first)get("password").focus();
  }
  function render(data){
    form.hidden=true;board.hidden=false;logout.hidden=false;status.textContent="";
    get("purpose").textContent=data.queueName;get("state").textContent=(data.open?"購買開關已開放":"購買已暫停")+" · 目前票價 "+data.price+" 枚";
    const waiting=data.rows.filter(row=>!row.called).length;
    get("counts").textContent=waiting+" 人等候 · "+(data.rows.length-waiting)+" 人已叫號";
    get("empty").hidden=!!data.rows.length;
    list.replaceChildren(...data.rows.map(row=>{
      const li=document.createElement("li"),details=document.createElement("div"),info=document.createElement("small"),state=document.createElement("em");
      details.textContent=row.name;
      const time=new Date(row.at).toLocaleString("zh-TW",{timeZone:"Asia/Taipei",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"});
      info.textContent=row.queueName+" · "+row.price+" 枚 · "+time;details.append(info);
      state.textContent=row.called?"已叫號":"等候中";li.classList.toggle("called",row.called);li.append(details,state);return li;
    }));
  }
  async function load(){
    const id=++revision;clearTimeout(timer);
    try{
      const res=await fetch("/admin/live-activities/queue",{cache:"no-store",signal:AbortSignal.timeout(7000)});
      if(id!==revision)return;
      if(res.status===401 || res.status===403){lock("");return;}
      if(!res.ok)throw Error();
      const {data}=await res.json();if(id===revision)render(data);
    }catch{if(id===revision)status.textContent="暫時無法更新名單，正在重新連線。";}
    finally{if(id===revision && form.hidden && !document.hidden)timer=setTimeout(load,2500);}
  }
  form.onsubmit=async e=>{
    e.preventDefault();if(loggingIn)return;loggingIn=true;const submit=form.querySelector("button");submit.disabled=true;
    try{
      const r=await fetch("/api/admin/session/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:get("password").value})});
      if(!r.ok)throw Error(r.status===401?"密碼錯誤，請重新輸入。":"登入失敗，請稍後再試。");
      form.reset();await load();if(!board.hidden)logout.focus();
    }catch(e){status.textContent=e.message;}finally{loggingIn=false;submit.disabled=false;}
  };
  logout.onclick=async()=>{
    ++revision;clearTimeout(timer);logout.disabled=true;
    try{const r=await fetch("/api/admin/session",{method:"DELETE"});if(!r.ok)throw Error();lock("已登出");}
    catch{status.textContent="登出失敗，請重試。";timer=setTimeout(load,2500);}
    finally{logout.disabled=false;}
  };
  document.addEventListener("visibilitychange",()=>{if(document.hidden){++revision;clearTimeout(timer);}else if(!loggingIn)void load();});
  window.addEventListener("pagehide",()=>{++revision;clearTimeout(timer);board.hidden=true;list.replaceChildren();});
  window.addEventListener("pageshow",()=>{void load();});
})();
