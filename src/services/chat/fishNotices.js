"use strict";

const {randomUUID} = require("node:crypto");
function avatar(raw) {
  for (const src of [raw?.profileImage,raw?.avatarUrl,raw?.profileImageUrl,raw?.profile_image_url,raw?.avatar,raw?.user?.profileImage]) {
    try { const u=new URL(src); if (u.protocol==="https:" && !u.username && !u.password) return u.href; } catch {}
  }
  return null;
}
function countValue(value) {
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(String(value ?? ""))) return null;
  const count = Number(String(value).replaceAll(",", ""));
  return Number.isSafeInteger(count) ? count : null;
}
function raidDetail(raw) {
  for (const data of [raw, raw.event, raw.event?.data, raw.tags]) {
    for (const field of ["viewers", "viewerCount", "viewer_count", "raiders", "msg-param-viewerCount"]) {
      const count = countValue(data?.[field]);
      if (count !== null) return count.toLocaleString("en-US") + " 人";
    }
  }
  const message = String(raw.message || raw.comment || "").replace(/<[^>]*>/g, " ");
  const match = message.match(/(?:party of|group of|視聴者数[：:])\s*([\d,]+)/i)
    || message.match(/([\d,]+)\s*(?:viewers?\b|raiders?\b|[位名人]\s*(?:觀眾|观众|の視聴者|でレイド))/i);
  const count = countValue(match?.[1]);
  return count === null ? "" : count.toLocaleString("en-US") + " 人";
}
function donationDetail(raw, bits) {
  const paid = String(raw.paidText || "").trim();
  if (bits) {
    const count = [raw.bits, raw.event?.bits, raw.amount, paid.match(/^([\d,]+)\s*bits?$/i)?.[1]].map(countValue).find(n => n > 0);
    return count ? count.toLocaleString("en-US") + " Bits" : "";
  }
  // The platform's own display keeps the original currency and decimal precision.
  if (paid.length <= 48 && /\d/.test(paid) && /[\p{Sc}A-Za-z元円]/u.test(paid)) return paid;
  const value = [raw.purchaseAmount, raw.amountValue, raw.amount?.value, raw.amount, raw.price, paid]
    .map(v => String(v ?? "").trim()).find(v => /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(v) && Number(v.replaceAll(",", "")) > 0);
  if (!value) return "";
  const unit = String(raw.currency || raw.amount?.currency || raw.unit || "").trim().slice(0,12);
  if (/^(?:NTD|TWD|NT\$|TWD\$)$/i.test(unit)) return "NT$" + value;
  return unit ? unit + " " + value : value;
}
function chatNotice(raw) {
  if (!raw || raw._onecommeHistory || raw._onecommeReplay || raw.isTest || raw.test ||
      (raw._onecommeEventType && !["comments","events","systemComment"].includes(raw._onecommeEventType))) return null;
  const platform=String(raw.service || "").toLowerCase();
  const kinds=[raw.giftType,raw.event?.kind,raw.type,raw.messageType,raw.payload?.type].map(x=>String(x || "").toLowerCase());
  const has=(...items)=>items.some(i=>kinds.includes(i));
  const gift=raw.isGift===true || has("membershipgift","subgift","submysterygift","giftpurchase");
  let kind, action, detail = "";
  if (has("raid","redirect","hosted") || raw.isRaid) {
    kind="raid";action="帶觀眾降落";detail=raidDetail(raw);
  } else if (platform==="youtube" && (has("membershipgift","membership","membershipitem","newsponsor","sponsor","milestonechat")
      || raw.isMembershipItem || /歡迎加入/.test(raw.membership?.sub || ""))) {
    kind="member";action=gift?"贈送會員":has("milestonechat") && !/歡迎加入/.test(raw.membership?.sub || "")?"慶祝會員里程碑":"加入會員";
  } else if (platform==="twitch" && (has("subscribe","subscription","sub","resub","subgift","submysterygift","giftpurchase","prime") || raw.isSubscribe || raw.isGift===true)) {
    kind="member";action=gift?"贈送訂閱":has("resub")?"續訂頻道":"加入訂閱";
  } else if (has("superchat","supersticker","donation","cheer","bits") || (platform==="twitch" && countValue(raw.bits)>0) || (raw.hasGift && !kinds.some(k=>k.includes("member") || k==="jewel") && donationDetail(raw,false)) || raw.isSuperChat || raw.hasDonation || raw.isDonation || raw.isPaid && !has("jewel")) {
    const bits=has("bits","cheer") || platform==="twitch" && countValue(raw.bits)>0;
    kind="donation";action=bits?"送出小奇點":"送出斗內";detail=donationDetail(raw,bits);
  } else return null;
  return {kind,action,detail,platform,name:raw.displayName || raw.name,avatar:avatar(raw),room:raw._onecommeServiceId,
    actor:raw.userId,source:raw.id};
}
class FishNotices {
  constructor(){this.seen=new Map();this.avatars=new Map();this.items=[];}
  session(epoch){
    if(epoch===this.epoch)return;
    this.epoch=epoch;this.seen.clear();this.avatars.clear();this.items=[];
  }
  remember(key,url){
    if(!key || !url)return;
    this.avatars.delete(key);this.avatars.set(key,url);
    if(this.avatars.size>300)this.avatars.delete(this.avatars.keys().next().value);
  }
  active(now){this.items=this.items.filter(n=>n.endsAt>now);return this.items;}
  accept(n,now=Date.now()){
    const name=String(n.name || "匿名觀眾").trim().slice(0,100) || "匿名觀眾";
    const who=n.platform+":"+(n.actor || name);
    const id=n.source && [n.platform,n.kind,n.source].join(":");
    const alias=[who,n.action].join(":");
    const byActor=this.seen.get(alias);
    const duplicate=(id && this.seen.get(id)) || (n.kind!=="donation" && byActor && now-byActor.at<5000 && byActor);
    if(duplicate){
      if(id && !this.seen.has(id)){
        this.seen.set(id,duplicate);
        if(this.seen.size>4096)this.seen.delete(this.seen.keys().next().value);
      }
      const prior=duplicate.notice;
      if(prior.endsAt<=now)return null;
      const detail=prior.detail || n.detail || "";
      const portrait=prior.avatar || avatar({avatarUrl:n.avatar});
      if(detail!==prior.detail || portrait!==prior.avatar){
        prior.detail=detail;prior.avatar=portrait;return prior;
      }
      return null;
    }
    const items=this.active(now), startsAt=Math.max(now,items.at(-1)?.endsAt || 0);
    const notice={id:randomUUID(),kind:n.kind,name,action:n.action,detail:n.detail || "",avatar:avatar({profileImage:n.avatar}) || this.avatars.get(who) || null,
      startsAt,endsAt:startsAt+4500};
    const entry={at:now,notice};
    if(id)this.seen.set(id,entry);
    if(n.kind!=="donation")this.seen.set(alias,entry);
    while(this.seen.size>4096)this.seen.delete(this.seen.keys().next().value);
    items.push(notice);return notice;
  }
}
module.exports={FishNotices,chatNotice,avatar,raidDetail};
