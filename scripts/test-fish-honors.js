"use strict";

const assert = require("node:assert/strict");
const { MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { FishSchool } = require("../src/services/chat/fishSchool");
const { FishBroadcast } = require("../src/services/stream/fishBroadcast");
const { FishHonors, taipeiDay } = require("../src/services/chat/fishHonors");
const { readRaids } = require("../src/services/chat/oneCommeRaids");
const { createObsFishRepository } = require("../src/adapters/mongo/obsFishCharacters");

async function check(db) {
  const repo = createObsFishRepository(n => db.collection(n));
  const host = {youtubeChannel:"youtube.com/@koi", twitchChannel:"twitch.tv/koi"};
  const gate = new FishBroadcast(host);
  const rooms = Object.entries(host).map(([platform,url])=>({id:platform,url,meta:{isLive:true,startTime:Date.now()-60000}}));
  gate.update(rooms);
  const school = new FishSchool({obsFishRepository:repo,liveCoins:{confirm:async()=>{}}},()=>{},gate);
  school.profile = async f => { f.progress = {level:1}; f.loaded = Date.now(); };
  const chat = (service,id,extra={}) => school.comment({service,userId:id,displayName:id,comment:"來了",
    _onecommeServiceId:service+"Channel",_onecommeEventType:"comments",...extra});
  const twitch = {id:"twitchChannel",service:"system",data:{id:"tw.raid-123",userId:"tw-42",
    meta:{type:"system"},displayName:"來訪主播"}};
  const youtube = {service:{id:"youtubeChannel"},serviceType:"youtube",event:{kind:"redirect"},
    user:{userId:"yt-UC123",name:"轉送主播"}};
  for (const [type,data] of [["systemComment",twitch],["comments",{comments:[twitch]}],["events",{events:youtube}]])
    for (const raid of readRaids({type,data})) await school.raid(raid);
  const rows = () => school.roster();
  assert.deepEqual(rows().map(r=>r.key).sort(),["twitch:42","youtube:UC123"]);
  assert(rows().every(r=>r.parachute && !r.firstIncense));
  assert.deepEqual(school.snapshot().journey.raiders, ["來訪主播","轉送主播"]);
  await school.journey.writes;
  const restored = new FishSchool({obsFishRepository:repo},()=>{},gate);
  restored.snapshot();
  restored.recordRaider("youtube", "next", "新主播");
  await restored.journey.writes;
  assert.deepEqual(restored.snapshot().journey.raiders, ["來訪主播","轉送主播","新主播"]);
  restored.visitors.clear();
  assert.deepEqual(restored.snapshot().journey.raiders, ["來訪主播","轉送主播","新主播"]);
  assert.equal(school.present("youtube:UC123"),false);
  assert.equal(school.fish.size,0);
  for (const packet of [{type:"connected",data:{comments:[twitch]}},{type:"events",data:{...youtube,user:null}},
    {type:"events",data:{...youtube,event:{kind:"subgift"}}},{type:"comments",data:{comments:[{...twitch,data:{...twitch.data,id:"normal",comment:"raid"}}]}}])
    assert.deepEqual(readRaids(packet),[]);
  await school.raid({...readRaids({type:"events",data:youtube})[0],key:"youtube:other",id:"other",room:"foreign"});
  for (const extra of [{isTest:true},{_onecommeEventType:"connected"},{isOwner:true},{isBot:true},
    {_onecommeReplay:true},{_onecommeServiceId:"foreign"},{hasGift:true},{meta:{type:"system"}},
    {comment:"!直播金幣登入 000000000000"}]) await chat("twitch","skip",extra);
  await Promise.all([chat("youtube","yt-UC123"),chat("twitch","123")]);
  assert.deepEqual(rows().filter(r=>r.firstIncense).map(r=>r.key),["youtube:UC123"]);
  assert(rows().find(r=>r.key==="youtube:UC123").parachute);
  await chat("twitch","123",{comment:"!降落 123"});
  assert.equal(rows().find(r=>r.key==="twitch:123").parachute,false);
  await chat("twitch","a",{displayName:"同名"}); await chat("twitch","b",{displayName:"同名"});
  await chat("twitch","owner",{isOwner:true,comment:"!降落 同名"});
  assert(!rows().some(r=>r.name==="同名" && r.parachute));
  await chat("twitch","owner",{isOwner:true,comment:"!降落 b"});
  assert(rows().find(r=>r.key==="twitch:b").parachute);
  assert.deepEqual(school.snapshot().journey.raiders, ["來訪主播","轉送主播","同名"]);
  const swimmer = school.fish.get("twitch:b");
  await chat("twitch","b");
  assert.equal(rows().find(r=>r.key===swimmer.key).chatCount, 2);
  swimmer.swamAt -= 300001;
  await chat("twitch","b");
  const returned = rows().find(r=>r.key===swimmer.key);
  assert.equal(returned.chatCount, 1);
  assert.equal(returned.swimSince, returned.lastChat);
  const mods = () => school.snapshot().roster.filter(r=>r.youtubeModerator).map(r=>r.key);
  await chat("youtube","mod",{isModerator:true});
  await chat("twitch","mod",{isModerator:true});
  await chat("youtube","foreignMod",{isModerator:true,_onecommeServiceId:"foreign"});
  await chat("youtube","mod",{isModerator:false,_onecommeReplay:true});
  await chat("youtube","mod");
  assert.deepEqual(mods(),["youtube:mod"]);
  await chat("youtube","mod",{isModerator:false});
  assert.deepEqual(mods(),[]);
  const recovered = new FishHonors(repo,()=>{});
  await recovered.sync(Date.now(),"twitch:next");
  assert.deepEqual(recovered.flags("youtube:UC123"),{firstIncense:true,parachute:true});
  const nextDay = new Date(taipeiDay(Date.now())+"T16:00:00Z").valueOf();
  assert.notEqual(taipeiDay(nextDay),taipeiDay(nextDay-1));
  await recovered.sync(nextDay,"twitch:next");
  assert.deepEqual(recovered.flags("youtube:UC123"),{firstIncense:false,parachute:false});
  assert(recovered.flags("twitch:next").firstIncense);
  gate.update([]);
  school.syncBroadcast();
  assert.deepEqual(school.snapshot().journey.raiders, []);
  await school.journey.writes;
  console.log("PASS shared daily first, Twitch raid, YouTube redirect, broadcaster fallback, restart, Taipei midnight, attendance isolation");
}

(async()=>{
  const mongo = await MongoMemoryServer.create();
  const client = new MongoClient(mongo.getUri());
  try { await client.connect(); await check(client.db("fish_honors_test")); }
  finally { await client.close(); await mongo.stop(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
