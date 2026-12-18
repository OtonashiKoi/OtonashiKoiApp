"use strict";
// Run once after deploying event support. Existing editor changes always win.
const { chapterId } = require("../src/services/story/villageEgret");
const npcId = "npc-village-egret";
const dialogue = (text, flow = {}) => ({ type: "dialogue", npcId, side: "center", stagePos: { center: { s: 1.7, ls: 1.45 } }, text, ...flow });
const chapter = {
  id: chapterId, completionCompanionKey: "egret", title: "村口的守夜人", zoneKey: "beginner", order: 91, enabled: true,
  backgroundUrl: "/uploads/story/village-egret/village-gate-v1.webp",
  nodes: [
    { type: "narration", text: "新手村的木門半開著。一名劍士坐在門邊，用舊布纏緊劍柄。聽見木劍磕上門框的聲音，她抬起了頭。" },
    dialogue("第一次出村？那把劍握緊一點。草裡的東西跑得比你想的快。"),
    { type: "choice", text: "你想問她……", options: [
      { text: "妳一直在這裡等人嗎？", jumpTo: "watch" },
      { text: "妳怎麼看出我是新手？", jumpTo: "sword" }
    ] },
    dialogue("嗯。幾個跟我一起守過城的人。要是他們經過，總得有人認得。", { label: "watch", jumpTo: "invite" }),
    dialogue("你剛才讓劍鞘撞了三次門框。前兩次，我還忍著沒回頭。", { label: "sword" }),
    { type: "choice", label: "invite", text: "她把劍收回鞘裡，望向村外。", options: [
      { text: "那要一起走嗎？" }, { text: "我陪妳找人，一起出村吧。" }
    ] },
    dialogue("好。我叫艾妲。出村這段，我走前面。"),
  ]
};
async function seed(db) {
  const now = new Date().toISOString();
  await db.collection("storyNpcs").updateOne({ id: npcId }, { $setOnInsert: {
    id: npcId, name: "艾妲", portraitUrl: "/uploads/story/village-egret/egret-dialogue-v1.webp", hubVisible: false,
    createdAt: now, updatedAt: now
  } }, { upsert: true });
  await db.collection("storyChapters").updateOne({ id: chapterId }, { $setOnInsert: {
    ...chapter, createdAt: now, updatedAt: now
  } }, { upsert: true });
  // Migrate existing chapters without touching the author's script or an explicit "無".
  await db.collection("storyChapters").updateOne(
    { id: chapterId, completionCompanionKey: { $exists: false } },
    { $set: { completionCompanionKey: chapter.completionCompanionKey } }
  );
}
module.exports = { chapter, seed };
if (require.main === module) {
  require("dotenv").config({ quiet: true });
  const { getMongoDb, closeMongoClient } = require("../src/adapters/mongo/createMongoClient");
  getMongoDb().then(seed).catch(e => { console.error(e.message); process.exitCode = 1; }).finally(closeMongoClient);
}
