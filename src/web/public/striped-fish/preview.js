"use strict";
function startFishPreview({sixPreview, phase, params, count, viewers, speak, syncRoster, setRaidBoard, onSixReady}) {
  if (params.get('raids') === '1') setRaidBoard(['栗子喵', '小羽 Ch.', '白桃汽水']);
  if (params.get('swim') === '1' && !sixPreview) {
    const names = ['小浪花', '小海苔', '星砂'];
    const now = Date.now();
    syncRoster(names.map((name, i) => ({
      key:'demo:'+i, platform:'demo', id:String(i), name, level:1, health:1,
      seen:now, swimSince:now - [1190000, 0, 600000][i],
      lastChat:i === 0 ? now - 1190000 : now, chatCount:[0, 1, 5][i]
    })));
    names.forEach((_, i) => {
      const fish = viewers.get('demo:'+i);
      fish.cruiseX = [.25, .5, .72][i];
      fish.x = [.14, .5, .87][i];
      fish.y = [.48, .1, .5][i];
    });
    for (const [i, message] of ['我回來了！', '一起游！', '再往前一點', '追上啦！'].entries()) {
      setTimeout(() => speak({service:'demo',userId:'0',displayName:names[0],comment:message},
        [.5,.85,1]), 13000 + i * 3000);
    }
    return;
  }
  if(sixPreview){
    const replay=document.getElementById('six-replay');
    document.getElementById('six-controls').hidden=false;
    replay.onclick=()=>location.reload();
    phase.textContent='載入六人演練…';
    async function openSix(){
      try{
        const response=await fetch('six-reef.json?v=1',{signal:AbortSignal.timeout(10000)});
        if(!response.ok)throw Error();
        const sixPlan=await response.json();
        syncRoster(sixPlan.names.map((name,i)=>{
          const key='demo:'+i,role=sixPlan.battle.roles[key];
          return {key,role,name,platform:'demo',id:String(i),
            level:16,tier:[null,'C','A'][i%3],health:1,seen:Date.now()};
        }));
        onSixReady(sixPlan);
        phase.textContent='雙坦・雙輸出・雙輔助';
      }catch{phase.textContent='演練載入失敗，請按重播。';}
    }
    void openSix();
  }else {
    const demoHonors = params.get('honors') === '1';
    const names = demoHonors ? ['小浪花','來訪主播','星砂'] : params.has('notices') ? ['小浪花','星砂','來訪主播'] : ['小浪花','小海苔','星砂'];
    let next = 0;
    function example(i) {
      speak({service:'demo',userId:String(i),displayName:names[i] || '觀眾'+String(i+1).padStart(2,'0'),
        comment:['一起游！','我來掩護！','看我的泡泡！'][i%3],membershipTier:[null,'C','SS'][i%3]},
        demoHonors ? [[.17,.42,1],[.54,.37,-1],[.83,.62,-1]][i] : undefined);
      if (demoHonors) {
        const f = viewers.get('demo:'+i);
        f.node.dataset.firstIncense = String(i===0);
        f.node.dataset.parachute=String(i===1);
        f.node.toggleAttribute('data-youtube-mod', i===2);
        if (!next) f.speech.hidden = true;
      }
    }
    for (let i=0; i<count; i++) {
      example(i);
      if (i>=3) viewers.get('demo:'+i).speech.hidden = true;
    }
    setInterval(() => example(next++%count),3800);
  }
}
