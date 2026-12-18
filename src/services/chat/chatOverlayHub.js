"use strict";

/**
 * 聊天室 overlay 即時留言中繼（純記憶體 SSE）。
 * 伺服器已連著 OneComme（commentFetcher），把每則留言廣播給訂閱的 overlay 客戶端，
 * 讓 chat.html 不必直連本機 OneComme，任何電腦免金鑰即可從 otonashikoi.org 讀取。
 */

const subscribers = new Set();
const recentComments = [];
const RECENT_COMMENT_LIMIT = 30;

const {FishNotices,chatNotice,avatar}=require("./fishNotices");
const notices=new FishNotices();
let school;
function publishNotice(n) {
  if (!n || !school?.syncBroadcast() || (n.room && !school.broadcast.accepts(n.room))) return;
  notices.session(school.epoch);
  const notice=notices.accept(n);
  if (notice && n.kind === "raid") school.recordRaider(n.platform, n.actor, n.name);
  if (notice) school.emit("fish-notice",{now:Date.now(),items:[notice]});
}
function attachFishSchool(sc) {
  if (!school && sc.obsFishRepository) {
    school = new (require("./fishSchool").FishSchool)(sc, (event, value) => {
      const packet = "event: " + event + "\ndata: " + JSON.stringify(value) + "\n\n";
      for (const res of fishSubscribers) {
        if (res.writableLength > 262144) { res.destroy(); continue; }
        res.write(packet);
      }
    });
    school.notifyRaid=raid=>publishNotice({kind:"raid",action:"帶觀眾降落",platform:raid.platform,
      name:raid.name,detail:raid.detail,actor:raid.id,avatar:raid.avatar,room:raid.room,source:raid.eventId});
    setInterval(() => school.tick(Date.now()).catch(err => console.warn("[OBS fish]", err.message)), 250).unref();
  }
  return school;
}
const fishSubscribers = new Set();
function serializeComment(comment) {
  return `data: ${JSON.stringify({ data: comment.raw || comment })}\n\n`;
}

function addSubscriber(res, fish = false) {
  if (fish && school) {
    school.syncBroadcast();
    notices.session(school.epoch);
    fishSubscribers.add(res);
    res.write("event: fish-start\ndata: " + JSON.stringify({...school.snapshot(),notices:school.broadcast.online?notices.active(Date.now()):[]}) + "\n\n");
  }
  subscribers.add(res);
  // 新開 OBS/browser source 時補送本次程序已收到的近期留言。
  // 前端以留言 id 去重，因此重新整理不會重複顯示既有 localStorage 紀錄。
  recentComments.forEach((comment) => {
    try {
      res.write(serializeComment(comment));
    } catch (_) {
      subscribers.delete(res);
    }
  });
}

function removeSubscriber(res) {
  fishSubscribers.delete(res);
  subscribers.delete(res);
}

/** 廣播一則 OneComme 留言給所有 overlay 訂閱者 */
function broadcastComment(comment) {
  if (!comment) return;
  // OneComme 重連時會送 connected 歷史包；overlay 只需要即時與本次程序的近期留言。
  if (comment.raw?._onecommeHistory === true) return;
  const raw=comment.raw || comment;
  if (school?.broadcast.accepts(raw._onecommeServiceId) && !raw._onecommeReplay && !raw.isTest && !raw.test) {
    notices.session(school.broadcast.epoch);
    notices.remember(raw.userId && raw.service+":"+raw.userId,avatar(raw));
    publishNotice(chatNotice(raw));
  }
  school?.comment(comment.raw || comment).catch(err => console.warn("[OBS fish] viewer:", err.message));
  recentComments.push(comment);
  if (recentComments.length > RECENT_COMMENT_LIMIT) recentComments.shift();
  // chat.html 期望 { data: <OneComme d> }；comment.raw 即原始 OneComme data。
  const payload = serializeComment(comment);
  subscribers.forEach((res) => {
    try {
      res.write(payload);
    } catch (_) {
      subscribers.delete(res);
    }
  });
}

function broadcastRaid(raid) {
  school?.raid(raid).catch(err => console.warn("[OBS fish] raid:",err.message));
}

function subscriberCount() {
  return subscribers.size;
}

module.exports = { publishNotice, broadcastRaid, attachFishSchool, addSubscriber, removeSubscriber, broadcastComment, subscriberCount };
