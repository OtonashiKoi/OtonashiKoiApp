"use strict";

const assert = require("node:assert/strict");
const { MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { FishBroadcast } = require("../src/services/stream/fishBroadcast");
const { FishSchool } = require("../src/services/chat/fishSchool");
const { createLiveCoins } = require("../src/adapters/mongo/liveCoins");
const { createObsFishRepository } = require("../src/adapters/mongo/obsFishCharacters");
const { winCoins, catalog } = require("../src/services/chat/liveCoinCatalog");

async function check(db) {
  const collection = n => db.collection(n);
  const repo = createLiveCoins(collection);
  const host = { youtubeChannel:"www.youtube.com/@koi", twitchChannel:"https://www.twitch.tv/koi", bindYoutubeUrl:"https://youtu.be/board" };
  const gate = new FishBroadcast(host);
  const room = {id:"host",url:host.twitchChannel,meta:{isLive:true}};
  const board = {id:"board",url:host.bindYoutubeUrl,meta:{isLive:true}};
  const foreign = {id:"other",url:"https://www.twitch.tv/else",meta:{isLive:true}};
  const sc = {liveCoins:repo,obsFishRepository:createObsFishRepository(collection),playerRepository:{findByExternalId:async()=>null},
    itemRepository:{findByExactName:async()=>[],findById:async()=>null},
    monsterService:{listMonsters:async()=>[{id:"test",name:"測試怪",zone:"beginner",calc:{maxHp:5,agi:1,atk:1,hit:100,level:1}}]}};
  const events=[];
  const school = new FishSchool(sc,(event,data)=>events.push({event,data}),gate);
  const talk = (id, words, r="host", extra={})=>school.comment({service:"twitch",userId:id,displayName:id,comment:words,
    _onecommeEventType:"comments",_onecommeServiceId:r,...extra});
  gate.update([board,foreign]);assert.equal(gate.check(),false);assert.equal(await school.practice("live"),null);
  gate.update([{...room,meta:{isLive:true,startTime:Date.now()+60000}},board]);assert.equal(gate.check(),false);
  gate.update([room,board,foreign]);assert(gate.check());await talk("a","來了");await talk("b","開打");await talk("c","打卡","board");
  assert.equal(school.present("twitch:a"),true);
  assert.equal(school.present("twitch:c"),false);
  school.attendance.set("twitch:b",Date.now()-20*60*1000);
  assert.equal(school.present("twitch:b"),false);
  school.next=0;await school.tick(Date.now());
  assert.deepEqual(new Set(school.battle.participants.values()),new Set(["twitch:a","twitch:b"]));
  const interrupted = school.battle.id;
  gate.ended("host");await school.tick(Date.now());assert.equal(school.battle,null);assert.equal(school.present("twitch:a"),false);
  assert.equal(await db.collection("liveFishCoinWins").findOne({_id:interrupted}),null);
  gate.update([room,board]);await talk("a","再來");await talk("b","再來");
  school.next=0;await school.tick(Date.now());
  const b=school.battle;
  b.actors.get("twitch:b").hp=0;
  b.actors.get("twitch:b").fish.health=0;
  b.actors.get("twitch:a").damage=5;
  b.ended=true;b.hp=0;
  const late = talk("late","剛到");
  await school.tick(Date.now());
  await late;
  assert.equal((await repo.view("twitch:late")).balance,winCoins);
  school.remove("twitch:late");
  await repo.award(b.id,["twitch:a","twitch:b"]);
  for(const key of ["twitch:a","twitch:b"]) {
    assert.equal((await repo.view(key)).balance,winCoins);
    assert.equal((await sc.obsFishRepository.find(key)).progress.exp,0);
  }
  assert.equal((await repo.view("twitch:c")).balance,0);
  // Next spawn revives fallen viewers but preserves a survivor's injury.
  const firstFish=school.fish.get("twitch:a"), secondFish=school.fish.get("twitch:b");
  firstFish.health=.5;
  async function finishEncounter() {
    school.battle.endAt=Date.now()-1;
    await school.tick(Date.now());
    assert.equal(school.battle,null);
    return events.at(-1).data;
  }
  async function spawnEncounter() {
    school.next=0;
    await school.tick(Date.now());
    return school.battle;
  }
  assert.equal((await finishEncounter()).wipedOut,false);
  assert.equal(secondFish.health,0);
  const next=await spawnEncounter();
  assert.equal(firstFish.health,.5);
  assert.equal(next.actors.get(secondFish.key).hp,next.actors.get(secondFish.key).maxHp);
  const kill=actor=>{actor.hp=0;actor.fish.health=0;};
  for(const actor of next.actors.values())kill(actor);
  await school.tick(Date.now());
  const defeat=await finishEncounter();
  assert.equal(defeat.finishedId,next.id);assert.equal(defeat.wipedOut,true);
  assert(defeat.roster.filter(f=>[firstFish.key,secondFish.key].includes(f.key)).every(f=>f.health===0));
  assert.equal(await db.collection("liveFishCoinWins").countDocuments({_id:next.id}),0);
  const list=sc.monsterService.listMonsters;
  sc.monsterService.listMonsters=async()=>[];
  assert.equal(await spawnEncounter(),null);assert.equal(firstFish.health,0);
  sc.monsterService.listMonsters=list;
  const revived=await spawnEncounter();
  assert.deepEqual([...revived.actors.keys()].sort(),[firstFish.key,secondFish.key]);
  for(const actor of revived.actors.values()){assert.equal(actor.hp,actor.maxHp);assert.equal(actor.fish.health,1);}
  assert.equal(events.at(-1).event,"fish-start");
  revived.until=0;await school.tick(Date.now());assert.equal((await finishEncounter()).wipedOut,false);
  // Broadcast closes while a monster is being selected: do not revive or start.
  firstFish.health=0;
  sc.monsterService.listMonsters=async()=>{gate.ended("host");return list();};
  assert.equal(await spawnEncounter(),null);assert.equal(firstFish.health,0);
  sc.monsterService.listMonsters=list;gate.update([room,board]);
  await checkJourney(sc, host, room);
  await checkChests(sc,repo);
  await checkFloating(sc, repo, host, room, board);
  const login=await repo.challenge();
  await talk("c","!直播金幣登入 "+login.code,"other");
  assert(!(await repo.session(login.secret)).key);
  await talk("b","!直播金幣登入 "+login.code,"board",{isTest:true});
  assert(!(await repo.session(login.secret)).key);
  await talk("a","!直播金幣登入 "+login.code,"board");
  await talk("b","!直播金幣登入 "+login.code,"board");
  assert.equal((await repo.session(login.secret)).key,"twitch:a");
  const item=catalog[0];
  for(let i=winCoins; i<item.price; i+=winCoins) await repo.award("win-"+i,["twitch:a"]);
  const before=(await repo.view("twitch:a")).balance;
  await Promise.all([repo.redeem("twitch:a",item.id),repo.redeem("twitch:a",item.id)]);
  assert.deepEqual(await repo.view("twitch:a"),{balance:before-item.price,owned:[item.id],style:item.id,skin:null,head:null,title:null,revision:1});
  await assert.rejects(()=>repo.redeem("twitch:a",catalog[1].id));
  await repo.equip("twitch:a",null);assert.equal((await repo.appearance("twitch:a")).style,null);
  await repo.equip("twitch:a",item.id);assert.equal((await repo.appearance("twitch:a")).style,item.id);
  const key="twitch:a";
  const skins=catalog.filter(item=>item.category==="skin"), titles=catalog.filter(item=>item.category==="title");
  assert.equal(skins.length,8);assert.equal(titles.length,9);
  const seasonalKey="youtube:four-seasons";
  const seasonalIds=["spring-lily","summer-fan","autumn-maple","winter-knit"];
  await repo.creditFloating([{id:"four-seasons-test", key:seasonalKey, periods:240}]);
  for(const [i,skin] of seasonalIds.entries()){
    const outfit={skin,plate:null,title:null};
    const receipt=await repo.applyOutfit(seasonalKey,outfit,i);
    assert.equal(receipt.balance,240-60*(i+1));
    assert.equal((await repo.appearance(seasonalKey)).skin,skin);
  }
  assert.deepEqual(new Set((await repo.view(seasonalKey)).owned),new Set(seasonalIds));
  const hatKey="youtube:hat-wardrobe";
  const hats=catalog.filter(item=>item.category==="head");
  assert.equal(hats.length,7);
  assert.equal(catalog.filter(item=>item.category==="plate").length,8);
  const budget=hats.reduce((sum,item)=>sum+item.price,0)+70;
  await repo.creditFloating([{id:"hat-test",key:hatKey,periods:budget}]);
  let hatWallet=await repo.view(hatKey);
  for(const hat of hats){
    const look={skin:null,plate:"cocoa-menu",title:"midnight-post",head:hat.id};
    hatWallet=await repo.applyOutfit(hatKey,look,hatWallet.revision);
    assert.equal((await repo.appearance(hatKey)).head,hat.id);
  }
  assert.equal(hatWallet.balance,0);
  const legacyChange=await repo.applyOutfit(hatKey,{skin:null,plate:null,title:null},hatWallet.revision);
  assert.equal(legacyChange.head,hats.at(-1).id);
  const bare=await repo.applyOutfit(hatKey,{skin:null,plate:null,title:null,head:null},legacyChange.revision);
  assert.equal(bare.head,null);
  assert.equal((await repo.equip(hatKey,hats[0].id)).balance,0);
  const newcomer="youtube:free-fish";
  const freeLook={plate:"village-sign",title:"meadow-traveler",skin:null};
  const free=await repo.applyOutfit(newcomer,freeLook,0);
  assert.equal(free.balance,0);assert.equal(free.style,freeLook.plate);assert.equal(free.title,freeLook.title);
  assert.deepEqual(new Set(free.owned),new Set([freeLook.plate,freeLook.title]));
  // A wallet created before skins/titles must retain its old plate and collection.
  await db.collection("liveFishCoinWallets").updateOne({_id:key},{$unset:{skin:"",title:"",revision:""}});
  assert.equal((await repo.view(key)).style,item.id);
  await assert.rejects(()=>repo.equip(key,skins[0].id),/請先兌換/);
  await assert.rejects(()=>repo.equip(key,null,"spent"),/找不到/);
  const price=skins[0].price+titles[0].price;
  for(let i=0;i<price;i+=winCoins)await repo.award("wardrobe-"+i,[key]);
  await Promise.all([repo.redeem(key,skins[0].id),repo.redeem(key,titles[0].id),repo.redeem(key,titles[0].id)]);
  const dressed=await repo.view(key);
  assert.equal(dressed.balance,0);
  assert.equal(dressed.style,item.id);
  assert.equal(dressed.skin,skins[0].id);
  assert.equal(dressed.title,titles[0].id);
  assert.equal(dressed.revision,2);
  school.updateStyle(key,dressed);
  const withoutSkin=await repo.equip(key,null,"skin");
  school.updateStyle(key,withoutSkin);
  school.updateStyle(key,dressed);
  const row=school.roster().find(f=>f.key===key);
  assert.equal(row.skin,null);assert.equal(row.titleName,titles[0].name);
  assert.equal(row.style,item.id);
  assert.equal((await repo.equip(key,skins[0].id)).balance,0);
  const setKey="youtube:wardrobe", look={skin:skins[0].id,plate:item.id,title:titles[0].id};
  const total=skins[0].price+item.price+titles[0].price;
  await assert.rejects(()=>repo.applyOutfit(setKey,{...look,skin:item.id},0),/試穿資料/);
  await assert.rejects(()=>repo.applyOutfit(setKey,look,0),/直播金幣不足/);
  assert.equal(await db.collection("liveFishCoinWallets").findOne({_id:setKey}),null);
  for(let i=0;i<total;i+=winCoins)await repo.award("fitting-"+i,[setKey]);
  await repo.redeem(setKey,item.id);
  await db.collection("liveFishCoinWallets").updateOne({_id:setKey},{$unset:{revision:""}});
  const purchases=await Promise.all([repo.applyOutfit(setKey,look,0),repo.applyOutfit(setKey,look,0)]);
  for(const w of purchases){assert.equal(w.balance,0);assert.equal(w.revision,1);assert.equal(w.owned.length,3);}
  await assert.rejects(()=>repo.applyOutfit(setKey,{...look,title:null},0),/重新確認/);
  const conflict=await Promise.allSettled([
    repo.applyOutfit(setKey,{...look,plate:null},1),repo.applyOutfit(setKey,{...look,skin:null},1)
  ]);
  assert.equal(conflict.filter(result=>result.status==="fulfilled").length,1);
  const cleared=await repo.applyOutfit(setKey,{skin:null,plate:null,title:null},2);
  assert.equal(cleared.balance,0);assert.equal(cleared.owned.length,3);assert.equal(cleared.skin,null);
  assert.equal((await repo.applyOutfit(setKey,look,3)).balance,0);
  assert.equal(winCoins,1);
  const old="twitch:legacy", person={key:old,name:"潮汐"}, guest={key:"youtube:new",name:"浪花"};
  await db.collection("liveFishCoinWins").insertOne({_id:"historical",amount:10,recipients:[old]});
  await repo.award("new-victory",[old,guest.key]);
  assert.equal((await repo.view(old)).balance,11);
  const activity=repo.activities,wheel="first-wheel",raffle="first-raffle",queue="first-queue";
  const toggle=(kind,open,round)=>activity.manage({kind,round,action:"toggle",open});
  await assert.rejects(activity.join("wheel",wheel,person,()=>true),/暫停/);
  await toggle("all",true);
  await assert.rejects(activity.join("wheel",wheel,person,()=>false),/留言/);
  const spins=await Promise.all([1,2,3].map(()=>activity.join("wheel",wheel,person,()=>true)));
  assert.equal(new Set(spins.map(r=>r.id)).size,1);
  await toggle("raffle",false,raffle);
  await assert.rejects(activity.join("raffle",raffle,person,()=>true),/暫停/);
  await toggle("raffle",true,raffle);
  await activity.join("raffle",raffle,person,()=>true);
  await assert.rejects(activity.manage({kind:"raffle",round:raffle,action:"new"}),/先抽/);
  await activity.join("queue",queue,person,()=>true);
  await activity.join("queue",queue,guest,()=>true);
  await assert.rejects(activity.join("raffle",raffle,guest,()=>true),/不足/);
  await toggle("all",false);
  assert.equal((await activity.join("queue",queue,person,()=>false)).name,person.name);
  assert.equal((await repo.view(old)).balance,8);
  const queueState=await activity.board();
  assert.deepEqual(queueState.waiting.map(r=>r.name),[person.name,guest.name]);
  const first=queueState.waiting[0].id;
  await activity.manage({kind:"queue",round:queue,action:"next",entry:first});
  await assert.rejects(activity.manage({kind:"queue",round:queue,action:"next",entry:first}),/更新/);
  await assert.rejects(activity.manage({kind:"queue",round:queue,action:"new"}),/等候/);
  const drawn=await activity.manage({kind:"raffle",round:raffle,action:"draw"});
  assert.equal(drawn.raffle.winner,person.name);
  await activity.manage({kind:"raffle",round:raffle,action:"new"});
  await assert.rejects(activity.join("raffle",raffle,person,()=>true),/結束/);
  const recovered=await createLiveCoins(collection).activities.board();
  assert.equal(recovered.enabled,false);assert.equal(recovered.waiting[0].name,guest.name);
  assert.deepEqual(activity.feed(0).events.map(e=>e.kind),["wheel","raffle","queue","queue","called","winner"]);
  const settings=(kind,round,price,previousPrice,extra={})=>
    activity.manage({kind,round,price,previousPrice,action:"settings",...extra});
  await settings("wheel",wheel,3,1);
  await settings("raffle",recovered.raffle.id,5,1);
  for (const price of [0,-1,1.5,"2",Number.MAX_SAFE_INTEGER+1])
    await assert.rejects(settings("wheel",wheel,price,3),/整數/);
  await assert.rejects(settings("wheel",wheel,2,1),/其他視窗/);
  const changed=await settings("queue",queue,2,1,{queueName:"組隊副本",previousQueueName:"直播排隊"});
  assert.deepEqual([changed.wheel.price,changed.raffle.price,changed.queue.price],[3,5,2]);
  const veteran={key:"youtube:party",name:"小鯉"};
  await db.collection("liveFishCoinWins").insertOne({_id:"starting-credit",amount:10,recipients:[veteran.key]});
  await toggle("all",true);
  await assert.rejects(activity.join("wheel",wheel,veteran,()=>true),/重新確認/);
  await assert.rejects(activity.join("queue",queue,veteran,()=>true,{price:2,queueName:"舊用途"}),/重新確認/);
  assert.equal((await repo.view(veteran.key)).balance,10);
  for(const kind of ["wheel","raffle","queue"]){
    const r=changed[kind],quote={price:r.price,queueName:r.queueName};
    const [a,b]=await Promise.all([1,2].map(()=>activity.join(kind,r.id,veteran,()=>true,quote)));
    assert.equal(a.id,b.id);assert.equal(a.price,r.price);
  }
  assert.equal((await repo.view(veteran.key)).balance,0);
  await settings("queue",queue,4,2,{queueName:"下一場合作",previousQueueName:"組隊副本"});
  assert.deepEqual((await activity.roster()).rows.map(r=>[r.queueName,r.price,r.called]),
    [["直播排隊",1,true],["直播排隊",1,false],["組隊副本",2,false]]);
  assert.equal((await activity.join("queue",queue,veteran,()=>true,{price:2,queueName:"組隊副本"})).price,2);
  const nextWheel=await activity.manage({kind:"wheel",round:wheel,action:"new"});
  assert.equal(nextWheel.wheel.price,3);
  assert.equal((await createLiveCoins(collection).activities.board()).queue.queueName,"下一場合作");
  await assert.rejects(activity.join("wheel",nextWheel.wheel.id,veteran,()=>true,{price:3}),/不足/);
  const customer={key:"twitch:content-buyer",name:"觀眾乙"};
  await repo.award("content-seed",[customer.key]);
  const contentRound=async(kind,details)=>{
    const r=(await activity.board())[kind];
    return activity.manage({kind,action:"settings",round:r.id,price:1,previousPrice:r.price,
      previousQueueName:r.queueName,previousContentRevision:r.contentRevision,...details});
  };
  const options=["點歌","組隊","聊天話題"];
  const content=await contentRound("wheel",{options,description:"本場活動"});
  assert.deepEqual(content.wheelResults,options);
  await assert.rejects(contentRound("wheel",{options:["相同","相同"]}),/重複/);
  await assert.rejects(contentRound("wheel",{options:["單項"]}),/2 至 12/);
  await assert.rejects(activity.join("wheel",content.wheel.id,customer,()=>true,{price:1}),/活動內容/);
  const spin=await activity.join("wheel",content.wheel.id,customer,()=>true,{price:1,contentRevision:content.wheel.contentRevision});
  assert(options.includes(spin.result));assert.deepEqual(spin.options,options);
  await contentRound("wheel",{options:["新選項一","新選項二"]});
  assert.deepEqual(await activity.join("wheel",content.wheel.id,customer,()=>true),spin);
  await activity.manage({kind:"raffle",action:"draw",round:recovered.raffle.id});
  await activity.manage({kind:"raffle",action:"new",round:recovered.raffle.id});
  const prize="觀眾點歌券";
  await repo.award("content-raffle-seed",[customer.key]);
  const raffleCfg=(await contentRound("raffle",{prize,description:"限當場點歌"})).raffle;
  await assert.rejects(activity.join("raffle",raffleCfg.id,customer,()=>true,{price:1}),/活動內容/);
  const ticket=await activity.join("raffle",raffleCfg.id,customer,()=>true,{price:1,contentRevision:raffleCfg.contentRevision});
  assert.equal(ticket.prize,prize);
  await assert.rejects(contentRound("raffle",{prize:"另一個獎"}),/已有人報名/);
  const result=await activity.manage({kind:"raffle",action:"draw",round:raffleCfg.id});
  assert.equal(result.raffle.winner,customer.name);assert.equal(activity.feed(0).events.at(-1).prize,prize);
  const following=await activity.manage({kind:"raffle",action:"new",round:raffleCfg.id});
  assert.equal(following.raffle.prize,prize);
  const queueCfg=(await contentRound("queue",{queueName:"點歌",description:"請備好歌名"})).queue;
  await repo.award("content-queue-seed",[customer.key]);
  await assert.rejects(activity.join("queue",queueCfg.id,customer,()=>true,{price:1,queueName:"點歌"}),/活動內容/);
  const inQueue=await activity.join("queue",queueCfg.id,customer,()=>true,{price:1,queueName:"點歌",contentRevision:queueCfg.contentRevision});
  assert.equal(inQueue.description,"請備好歌名");assert.equal((await repo.view(customer.key)).balance,0);
  assert.deepEqual((await createLiveCoins(collection).activities.board()).wheel.options,["新選項一","新選項二"]);
  await checkBillboards(db,repo);
  await repo.logout(login.secret);assert.equal(await repo.session(login.secret),null);
  assert.equal(gate.check(Date.now()+46000),false);
  assert.equal(await db.collection("wallets").countDocuments(),0);
}

async function checkBillboards(db,repo) {
  const a=repo.activities, key="youtube:screen", user={key,name:"星砂"}, guest={key:"twitch:screen",name:"小浪花"};
  // Existing control documents predate the new activity.
  await db.collection("liveFishActivities").updateOne({_id:"control"},{$unset:{billboard:""}});
  const cfg=(await a.board()).billboard;
  const round=cfg.id;
  await a.manage({kind:"all",action:"toggle",open:true});
  const order={requestId:require("node:crypto").randomUUID(),previousId:null,price:1,message:"音無，辛苦了！"};
  const buy=(who,draft,live=true)=>a.join("billboard",round,who,()=>live,draft);
  await assert.rejects(buy(user,{...order,message:" "} ),/留言/);
  await assert.rejects(buy(user,{...order,message:"魚".repeat(33)}),/32/);
  await assert.rejects(buy(user,order,false),/留言/);
  await assert.rejects(buy(user,order),/不足/);
  await repo.award("screen-1",[key,guest.key]);await repo.award("screen-2",[key]);
  await assert.rejects(buy(user,{...order,colors:["red"]}),/配色/);
  await assert.rejects(buy(user,{...order,colors:["#123456","#abcdef"]}),/票價/);
  await assert.rejects(buy(user,{...order,price:3,colors:["#123456","#abcdef"]}),/不足/);
  const [first,retry]=await Promise.all([buy(user,order),buy(user,order)]);
  assert.deepEqual(first,retry);assert.equal(first.endsAt-first.startsAt,6000);
  assert.equal((await repo.view(key)).balance,1);
  const again={...order,previousId:first.id,requestId:require("node:crypto").randomUUID()};
  await assert.rejects(buy(user,again),/播完/);
  await repo.award("screen-solid",[guest.key]);
  const single={...order,message:"<b>原樣</b>",price:2,colors:["#AB1234"]};
  const second=await buy(guest,single);
  assert.deepEqual(second.colors,["#ab1234"]);assert.equal(second.price,2);
  assert.equal((await repo.view(guest.key)).balance,0);
  await assert.rejects(buy(guest,{...single,colors:["#888888"]}),/重新確認/);
  assert.equal(second.startsAt,first.endsAt);
  assert.deepEqual((await createLiveCoins(n=>db.collection(n)).activities.schedule()).map(r=>r.message),[order.message,second.message]);
  assert.equal((await a.schedule(second.at+1)).length,0);
  assert(!a.feed(0).events.some(e=>e.kind==="billboard"));
  await a.manage({kind:"billboard",round,action:"toggle",open:false});
  const now=Date.now;
  Date.now=()=>second.endsAt+10;
  try{
    await assert.rejects(buy(user,again),/暫停/);
    await a.manage({kind:"billboard",round,action:"toggle",open:true});
    await a.manage({kind:"billboard",round,action:"settings",price:1,previousPrice:1,seconds:3});
    await assert.rejects(buy(user,again),/內容已更新/);
    await repo.award("screen-gradient-1",[key]);await repo.award("screen-gradient-2",[key]);
    const gradient={...again,contentRevision:1,price:3,colors:["#123456","#abcdef"]};
    const third=await buy(user,gradient);
    assert.deepEqual((await buy(user,gradient)),third);
    assert.equal(third.price,3);assert.deepEqual(third.colors,gradient.colors);
    assert.equal(third.endsAt-third.startsAt,3000);
    await assert.rejects(buy(user,order),/訂單已更新/);
    assert.equal((await repo.view(key)).balance,0);
  }finally{Date.now=now;}
}

async function checkChests(sc, repo) {
  const {FishJourney}=require("../src/services/chat/fishJourney");
  const key="twitch:chest-tester", other="youtube:chest-tester";
  const control=await repo.activities.board();
  await repo.activities.manage({kind:"all",action:"toggle",open:true});
  await repo.award("chest-test-money",[key,other]);
  const j=new FishJourney(sc.obsFishRepository);
  const now=Date.now();
  await j.checkpoint(["test:chests"],now);
  j.state.fishMs=2999*60000;
  j.sample(now,[now+60000]); j.sample(now+10000,[now+60000]);
  assert.equal(j.state.fishMs,3000*60000);
  await j.visit(repo.activities,now+10000);
  const c=j.chest();assert.equal(c.options.length,3);
  const quote={round:c.id,choice:2,price:1}, vote=(k,q)=>repo.activities.voteChest({key:k},q,()=>c);
  await Promise.all([vote(key,quote),vote(key,quote)]);
  await assert.rejects(vote(key,{...quote,choice:0}));
  await assert.rejects(vote("twitch:empty-wallet",quote));
  await vote(other,quote);assert.deepEqual(await repo.activities.chestVotes(c.id),[0,0,2]);
  assert.equal((await repo.view(key)).balance,0);
  const reloaded=new FishJourney(sc.obsFishRepository);
  await reloaded.checkpoint(["test:chests"],now+11000);
  assert.equal(reloaded.chest().id,c.id);
  await reloaded.visit(repo.activities,c.endsAt);
  assert.equal(reloaded.state.voyage.result.name,c.options[2].name);
  assert.equal(reloaded.state.voyage.effects[c.options[2].id],c.endsAt+180000);
  assert.equal(reloaded.state.voyage.next,6000);
  assert.equal(await reloaded.visit(repo.activities,c.endsAt+1),false);
  reloaded.state.fishMs=6000*60000;
  await reloaded.visit(repo.activities,c.endsAt+2000);
  const empty=reloaded.chest();
  await reloaded.visit(repo.activities,empty.endsAt);
  assert.equal(reloaded.chest(),null);assert.equal(reloaded.state.voyage.result,null);
  assert.equal(reloaded.state.voyage.next,9000);
  await repo.activities.manage({kind:"all",action:"toggle",open:control.enabled});
}

async function checkJourney(sc, host, room) {
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    const gate = new FishBroadcast(host);
    const yt = {id:"yt", url:host.youtubeChannel, meta:{isLive:true, url:"https://youtu.be/journey-one"}};
    const tw = {...room, meta:{isLive:true, startTime:now-1000}};
    let rooms = [yt];
    gate.update(rooms);
    const school = new FishSchool(sc, () => {}, gate);
    const state = () => school.snapshot().journey;
    const expected = (metres, speed) => {
      const sample=state();
      assert.equal(sample.live,true); assert.equal(sample.metres,metres*10); assert.equal(sample.speed,speed*10);
    };
    const talk = (i, extras) => school.comment({service:"youtube",userId:String(i),displayName:"viewer"+i,
      comment:"游",_onecommeEventType:"comments",_onecommeServiceId:"yt",...extras});
    function advance(ms) {
      const end = now+ms;
      while (now < end) {
        now = Math.min(end, now+20000);
        gate.update(rooms, now);
        school.syncBroadcast();
        state();
      }
    }
    await talk(0);
    await talk("bot",{isBot:true});
    await talk("past",{_onecommeReplay:true});
    expected(0,1);
    advance(60000); expected(1,1);
    rooms = [yt,tw]; gate.update(rooms);
    for (let i=1;i<10;i++) await talk(i);
    advance(60000); expected(11,10);
    school.fish.get("youtube:1").owner = school.fish.get("youtube:0").owner = "shared";
    expected(11,9);
    school.battle = {actors:new Map(), summary:() => ({})};
    expected(11,0); advance(60000); expected(11,0);
    school.fish.get("youtube:2").health = 0;
    school.battle = null;
    expected(11,8);
    advance(30000); expected(15,8);
    rooms = [tw]; gate.update(rooms); expected(15,8);
    advance(5000);
    await school.journey.writes;
    const saved = state().metres;
    const reloaded = new FishSchool(sc, () => {}, gate);
    reloaded.snapshot(); await reloaded.journey.writes;
    assert.equal(reloaded.snapshot().journey.metres,saved);
    // A new stream in the same room resets even when polls miss the offline interval.
    rooms = [{...tw,meta:{...tw.meta,startTime:now}}]; gate.update(rooms);
    school.syncBroadcast(); expected(0,0); await school.journey.writes; expected(0,0);
    gate.ended(room.id); school.syncBroadcast(); assert.equal(state().live,false);
    rooms=[yt]; yt.meta.url="https://youtu.be/journey-two"; gate.update(rooms);
    school.syncBroadcast(); await talk(0);
    advance(21*60000); expected(20,0);
    await school.journey.writes;
  } finally { Date.now=realNow; }
}

async function checkFloating(sc, repo, host, room, board) {
  const realNow = Date.now;
  const start = realNow();
  let now = start;
  Date.now = () => now;
  try {
    const gate = new FishBroadcast(host);
    const school = new FishSchool(sc, () => {}, gate);
    school.next = Infinity;
    const key = "twitch:drifter";
    const balance = async () => (await repo.view(key)).balance;
    const talk = (id, service="host") => school.comment({service:"twitch", userId:id, displayName:id, comment:"游",
      _onecommeEventType:"comments", _onecommeServiceId:service});
    async function advance(seconds) {
      const end = now + seconds*1000;
      while (now < end) {
        now = Math.min(end, now+20000);
        gate.update([room,board], now);
        school.next = Infinity;
        await school.tick(now);
      }
    }
    gate.update([room,board], now);
    await talk("drifter"); await talk("offboard","board");
    await advance(240); await talk("drifter"); await advance(59);
    assert.equal(await balance(),0);
    school.fish.get(key).health = 0;
    await advance(1); await school.tick(now); assert.equal(await balance(),1);
    await advance(300); assert.equal(await balance(),2);
    // Refreshing a roster / reconnecting an overlay cannot change the clock.
    school.snapshot(); school.snapshot();
    await advance(840); assert.equal(await balance(),4); // 20 min after last chat
    await advance(301); assert.equal(await balance(),4);
    await talk("drifter"); await advance(299);
    gate.ended("host"); await school.tick(now);
    await advance(301); assert.equal(await balance(),4); // new broadcast needs a new entry
    await talk("drifter"); await advance(300); assert.equal(await balance(),5);
    assert.equal((await repo.view("twitch:offboard")).balance,0);

    const { FishFloatRewards } = require("../src/services/chat/fishFloatRewards");
    const clocks = new FishFloatRewards();
    const first = {key:"youtube:alias"}, second = {key:"twitch:alias",owner:"shared"};
    clocks.touch(first,now,1200000);
    first.owner="shared"; clocks.touch(first,now+1000,1200000);
    clocks.touch(second,now+4000,1200000);
    clocks.advance(now+300000);
    const rows=[...clocks.pending.values()];
    await Promise.all([repo.creditFloating(rows),repo.creditFloating(rows)]);
    clocks.advance(now+600000); await clocks.flush(repo,now+600000);
    await repo.creditFloating(rows);
    assert.equal((await repo.view(first.key)).balance,2);
    assert.equal((await repo.view(second.key)).balance,0);
    clocks.leave(first.owner,first.key,now+601000);
    clocks.advance(now+900000);await clocks.flush(repo,now+900000);
    assert.equal((await repo.view(first.key)).balance,3);
  } finally { Date.now = realNow; }
}

(async()=>{
  const memory=await MongoMemoryServer.create(), client=await MongoClient.connect(memory.getUri());
  try{await check(client.db("isolated"));console.log("PASS live gate, full-party kill payout, five-minute floating credits, idle/stop, linked accounts, retry, wallet and redemption");}
  finally{await client.close();await memory.stop();}
})().catch(e=>{console.error(e);process.exitCode=1;});
