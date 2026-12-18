"use strict";

const { randomUUID, randomInt } = require("node:crypto");
const kinds = ["wheel","raffle","queue","billboard","poll"];
const defaultWheelResults = ["泡泡雨","珊瑚花火","星光潮汐"];
class ActivityError extends Error {}
const reject = message => { throw new ActivityError(message); };
const defaultQueueName = "直播排隊";
const round = (id,price=1) => ({id,open:true,price});
const emptyPoll = id => ({...round(id),open:false,question:"",options:[]});
const initial = () => ({enabled:false, ...Object.fromEntries(kinds.map(kind => [kind,kind==="poll"?emptyPoll("first-poll"):round("first-"+kind)]))});

function cleanText(value,limit,label,required=false) {
  if (typeof value!=="string" || value.trim().length>limit || (required && !value.trim()))
    reject(label+"請填"+(required?" 1 至 ":"最多 ")+limit+" 個字。");
  return value.trim();
}
function billboardColors(colors=[]) {
  if (!Array.isArray(colors) || colors.length>2 || !colors.every(c=>typeof c==="string" && /^#[0-9a-f]{6}$/i.test(c)))
    reject("請重新選擇文字配色。");
  return colors.map(c=>c.toLowerCase());
}
function cleanOptions(options,label="轉盤獎項") {
  if (!Array.isArray(options) || options.length<2 || options.length>12) reject(label+"請設定 2 至 12 項。");
  const names=options.map(value=>cleanText(value,24,label,true));
  if (new Set(names).size!==names.length) reject(label+"不可重複。");
  return names;
}

function createLiveActivities(collection, earned) {
  const control = () => collection("liveFishActivities");
  const wallets = () => collection("liveFishCoinWallets");
  let tail = Promise.resolve(), cache, sequence = 0, lastEntryAt = 0;
  const feed = [], instance = randomUUID();
  // The game lease allows one writer runtime. Serialize controls and payments at this boundary.
  function write(work) {
    const result = tail.then(work);
    tail = result.catch(()=>{});
    return result;
  }
  async function config() {
    const state = await (await control()).findOne({_id:"control"}, {projection:{_id:0}}) || initial();
    for (const kind of kinds) {
      state[kind] ??= kind==="poll"?emptyPoll("first-poll"):round("first-"+kind);
      state[kind].price ??= 1;
      state[kind].description ??= "";
      state[kind].contentRevision ??= 0;
    }
    state.billboard.seconds ??= 6;
    state.billboard.solidFee ??= 1;
    state.billboard.gradientFee ??= 2;
    state.wheel.options ??= defaultWheelResults;
    state.raffle.prize ??= "直播抽獎";
    state.queue.queueName ??= defaultQueueName;
    return state;
  }
  async function save(state) {
    await (await control()).updateOne({_id:"control"},{$set:state},{upsert:true});
    cache = null;
  }
  function emit(kind, receipt) {
    feed.push({seq:++sequence,kind,...receipt});
    if (feed.length > 500) feed.shift();
    cache = null;
  }
  async function entries(kind,id) {
    const path = "activities."+kind;
    const docs = await (await wallets()).find({[path+".round"]:id},{projection:{_id:0,[path]:1}}).toArray();
    return docs.map(d=>d.activities[kind]).sort((a,b)=>a.at-b.at || a.id.localeCompare(b.id));
  }
  async function board() {
    if (cache && Date.now()-cache.at<1500) return cache.value;
    const state = await config();
    const [raffle,queue,groups] = await Promise.all([
      entries("raffle",state.raffle.id),entries("queue",state.queue.id),
      (await wallets()).aggregate([
        {$match:{"activities.poll.round":state.poll.id}},
        {$group:{_id:"$activities.poll.choice",votes:{$sum:1}}}
      ]).toArray()
    ]);
    const totals=new Map(groups.map(row=>[row._id,row.votes]));
    const pollVotes=state.poll.options.map(option=>totals.get(option) || 0);
    const value = {...state,pollVotes,raffleCount:raffle.length,
      waiting:queue.filter(r=>!r.called).map(({id,name,queueName=defaultQueueName})=>({id,name,queueName})), wheelResults:state.wheel.options};
    cache = {at:Date.now(),value};
    return value;
  }
  // Each wallet keeps its latest paid message until its slot ends. The schedule and
  // debit share one atomic write, so restarting the process cannot lose a paid slot.
  let scheduleCache;
  async function schedule(endedAt=0) {
    const now=Date.now();
    if (!scheduleCache || now-scheduleCache.at>1500) {
      const path="activities.billboard";
      const docs=await (await wallets()).find({[path+".endsAt"]:{$gt:now}},
        {projection:{_id:0,[path]:1}}).sort({[path+".endsAt"]:1}).toArray();
      scheduleCache={at:now,rows:docs.map(d=>d.activities.billboard)};
    }
    return scheduleCache.rows.filter(r=>r.endsAt>now && r.at>=endedAt);
  }
  return {
    tankPoll:()=>write(async()=>{
      const b=await board();
      if(!b.enabled || !b.poll.open || !b.poll.question)return null;
      return {id:b.poll.id,question:b.poll.question,options:b.poll.options,votes:b.pollVotes};
    }),
    chestBallots:roundId=>write(async()=>{
      const rows=await (await wallets()).find({"activities.chest.round":roundId},{projection:{"activities.chest.choice":1}}).toArray();
      return rows.map(row=>[row._id,row.activities.chest.choice]);
    }),
    chestVotes:roundId=>write(async()=>{
      const ballots = await entries("chest",roundId);
      const votes = [0,0,0];
      for (const ballot of ballots) votes[ballot.choice]++;
      return votes;
    }),
    voteChest(session, quote, active) {
      return write(async()=>{
        const {round, choice} = quote;
        if (typeof round !== "string" || !Number.isInteger(choice) || choice < 0 || choice > 2 || quote.price !== 1)
          reject("請重新選擇寶箱。");
        const coll = await wallets();
        const old = (await coll.findOne({_id:session.key},{projection:{"activities.chest":1}}))?.activities?.chest;
        if (old?.round === round) {
          if (old.choice !== choice) reject("你已經投過這輪寶箱。");
          return old;
        }
        if (!(await config()).enabled) reject("主播已暫停互動購買。");
        const income = await earned(session.key);
        await coll.updateOne({_id:session.key},{$setOnInsert:{spent:0,owned:[]}},{upsert:true});
        const chest = active();
        if (!chest || chest.id !== round || chest.endsAt <= Date.now()) reject("投票已截止，或尚未在本場直播留言。");
        const receipt = {round,id:randomUUID(),choice,at:Date.now(),price:1};
        const result = await coll.updateOne({_id:session.key,spent:{$lte:income-1},"activities.chest.round":{$ne:round},
          $expr:{$lt:["$$NOW",new Date(chest.endsAt)]}},{$inc:{spent:1,revision:1},$set:{"activities.chest":receipt}});
        if (!result.matchedCount) reject(Date.now()>=chest.endsAt ? "寶箱投票已截止。" : "直播金幣不足。");
        return receipt;
      });
    },
    schedule:(endedAt)=>write(()=>schedule(endedAt)),
    // Read after queued writes so a stale in-flight read cannot repopulate the cache after a pause.
    board:()=>write(board),
    roster:()=>write(async()=>{
      const {queue,enabled} = await config();
      const rows = (await entries("queue",queue.id)).map(r=>({
        name:r.name,queueName:r.queueName ?? defaultQueueName,price:r.price ?? 1,at:r.at,called:!!r.called
      }));
      return {queueName:queue.queueName,price:queue.price,open:enabled && queue.open,rows};
    }),
    feed(after) {return {instance,cursor:sequence,events:feed.filter(e=>e.seq>after)};},
    async mine(key) {
      return (await (await wallets()).findOne({_id:key},{projection:{activities:1}}))?.activities || {};
    },
    join(kind,id,session,canJoin,quote={},endedAt=0) {
      return write(async()=>{
        if (!kinds.includes(kind)) reject("找不到這個活動。");
        const cfg = await config(), active = cfg[kind];
        if (active.id!==id) reject("這一輪已結束，請重新確認。");
        const path = "activities."+kind, coll = await wallets();
        const existing = (await coll.findOne({_id:session.key},{projection:{[path]:1}}))?.activities?.[kind];
        const isMessage=kind==="billboard";
        let message, colors;
        let price=active.price;
        if (isMessage) {
          colors=billboardColors(quote.colors);
          price += [0,active.solidFee,active.gradientFee][colors.length];
          if (!Number.isSafeInteger(price)) reject("票價超出範圍。");
          message=typeof quote.message==="string" ? quote.message.normalize("NFC").replace(/\s+/gu," ").trim() : "";
          if (!message || Array.from(message).length>32 || /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(message) || !message.replace(/[\p{Cf}\p{M}\s]/gu,""))
            reject("留言請填 1 至 32 個可顯示的字。");
          if (typeof quote.requestId!=="string" || !/^[0-9a-f-]{36}$/i.test(quote.requestId)) reject("請重新確認留言。");
          if (existing?.requestId===quote.requestId) {
            if (existing.message!==message || JSON.stringify(existing.colors ?? [])!==JSON.stringify(colors)) reject("留言已變更，請重新確認。");
            return existing;
          }
          if ((quote.previousId ?? null)!==(existing?.id ?? null)) reject("訂單已更新，請重新確認。");
          if (existing?.endsAt>Date.now() && existing.at>=endedAt) reject("上一則留言播完後即可再次購買。");
        } else if (existing?.round===id) {
          if (kind==="poll" && quote.choice!==existing.choice) reject("本輪已投給「"+existing.choice+"」。");
          return existing;
        }
        if (kind==="poll" && (!active.question || !active.options.includes(quote.choice))) reject("請重新選擇本輪投票選項。");
        if (!cfg.enabled || !active.open || active.winner) reject("這個活動已暫停購買。");
        // Old clients only offered one coin and the original queue.
        if ((quote.price === undefined ? 1 : quote.price) !== price ||
            (kind==="queue" && (quote.queueName === undefined ? defaultQueueName : quote.queueName) !== active.queueName))
          reject("票價或排隊用途已更新，請重新確認。");
        if ((quote.contentRevision ?? 0)!==active.contentRevision) reject("活動內容已更新，請重新確認。");
        const income = await earned(session.key);
        if (!canJoin()) reject("請在音無當場直播聊天室留言後再參加。");
        await coll.updateOne({_id:session.key},{$setOnInsert:{spent:0,owned:[]}},{upsert:true});
        lastEntryAt = Math.max(Date.now(),lastEntryAt+1);
        const receipt = {round:id,id:randomUUID(),name:String(session.name).slice(0,120),at:lastEntryAt,price};
        if (kind==="poll") receipt.choice=quote.choice;
        if (kind==="queue") receipt.queueName=active.queueName;
        receipt.description=active.description;
        if (kind==="raffle") receipt.prize=active.prize;
        if (kind==="wheel") {
          receipt.options=active.options;
          receipt.result=active.options[randomInt(active.options.length)];
        }
        if (isMessage) {
          const pending=await schedule(endedAt);
          if (pending.length>=12) reject("目前待播已滿，請稍後再試。");
          receipt.at=Date.now();
          receipt.startsAt=Math.max(receipt.at+1500,pending.at(-1)?.endsAt || 0);
          receipt.endsAt=receipt.startsAt+active.seconds*1000;
          Object.assign(receipt,{message,colors,requestId:quote.requestId});
          if (!canJoin()) reject("直播已結束或在場資格已過期。");
        }
        const guard=isMessage ? {[path+".id"]:existing?.id ?? null} : {[path+".round"]:{$ne:id}};
        const payment = await coll.updateOne({_id:session.key,spent:{$lte:income-price},...guard},
          {$set:{[path]:receipt},$inc:{spent:price,revision:1}});
        if (!payment.matchedCount) reject("直播金幣不足。");
        if (isMessage) scheduleCache=null;
        else if (kind==="poll") cache=null;
        else emit(kind,receipt);
        return receipt;
      });
    },
    manage(body) {
      return write(async()=>{
        const {kind,action} = body, cfg = await config();
        if (action==="toggle" && kind==="all" && typeof body.open==="boolean") cfg.enabled=body.open;
        else {
          if (!kinds.includes(kind)) reject("找不到這個活動。");
          const current = cfg[kind];
          if (current.id!==body.round) reject("輪次已更新，請再確認。");
          if (action==="toggle" && typeof body.open==="boolean") {
            if (current.winner && body.open) reject("本輪已開獎，請開新一輪。");
            if (kind==="poll" && body.open && !current.question) reject("請先儲存投票題目與選項。");
            current.open=body.open;
          } else if (action==="settings") {
            if (!Number.isSafeInteger(body.price) || body.price<1) reject("票價請填至少 1 枚的整數。");
            if (body.previousPrice!==current.price || (kind==="queue" && body.previousQueueName!==current.queueName))
              reject("設定已由其他視窗更新，請核對後再儲存。");
            if ((body.previousContentRevision ?? 0)!==current.contentRevision)
              reject("活動內容已由其他視窗更新，請重新確認。");
            const changes={};
            if (body.description!==undefined) changes.description=cleanText(body.description,200,"活動說明");
            if (kind==="queue") changes.queueName=cleanText(body.queueName,60,"排隊用途",true);
            if (kind==="billboard") {
              for (const field of ["solidFee","gradientFee"]) {
                const fee=body[field] ?? current[field];
                if (!Number.isSafeInteger(fee) || fee<0 || !Number.isSafeInteger(fee+body.price))
                  reject("配色加價請填零或正整數。");
                changes[field]=fee;
              }
            }
            if (kind==="billboard" && body.seconds!==undefined) {
              if (!Number.isInteger(body.seconds) || body.seconds<3 || body.seconds>12) reject("播出時間請填 3 至 12 秒。");
              changes.seconds=body.seconds;
            }
            if (kind==="wheel" && body.options!==undefined) changes.options=cleanOptions(body.options);
            if (kind==="poll") {
              changes.question=cleanText(body.question,80,"投票題目",true);
              changes.options=cleanOptions(body.options,"投票選項");
            }
            if (kind==="raffle" && body.prize!==undefined) changes.prize=cleanText(body.prize,80,"本輪獎品",true);
            const changedKeys=Object.keys(changes).filter(k=>JSON.stringify(changes[k])!==JSON.stringify(current[k]));
            if (kind==="poll" && (changedKeys.length || body.price!==current.price) &&
                await (await wallets()).findOne({"activities.poll.round":current.id},{projection:{_id:1}}))
              reject("本輪已有付費投票，請在下一輪修改設定。");
            if (changedKeys.length) {
              if (kind==="raffle" && (current.winner || (await entries(kind,current.id)).length))
                reject("本輪已有人報名，請在下一輪設定新獎品與說明。");
              Object.assign(current,changes);
              // Queue names already have their own quote and stale-edit check.
              if (changedKeys.some(k=>k!=="queueName")) current.contentRevision++;
            }
            current.price=body.price;
          } else if (kind==="raffle" && action==="draw") {
            if (current.winner) return board();
            const rows = await entries(kind,current.id);
            if (!rows.length) reject("還沒有人報名。");
            current.winner=rows[randomInt(rows.length)].name;
            current.drawnAt=Date.now();
            current.open=false;
          } else if (kind==="queue" && action==="next") {
            const next=(await entries(kind,current.id)).find(r=>!r.called);
            if (!next || next.id!==body.entry) reject("隊伍已更新，請再確認。");
            const result=await (await wallets()).updateOne({"activities.queue.id":next.id,"activities.queue.round":current.id},
              {$set:{"activities.queue.called":true}});
            if (!result.matchedCount) reject("隊伍已更新，請再確認。");
            emit("called",{name:next.name,queueName:next.queueName ?? defaultQueueName});
            return board();
          } else if (action==="new" && kind!=="billboard") {
            if (kind==="raffle" && !current.winner && (await entries(kind,current.id)).length) reject("請先抽出本輪得主。");
            if (kind==="queue" && (await entries(kind,current.id)).some(r=>!r.called)) reject("隊伍裡還有人等候叫號。");
            if (kind==="poll" && current.open) reject("請先截止投票，再開新一輪。");
            cfg[kind]=round(randomUUID(),current.price);
            const next=cfg[kind];
            next.description=current.description;
            if (kind==="poll") Object.assign(next,{open:false,question:current.question,options:current.options});
            if (kind==="queue") next.queueName=current.queueName;
            if (kind==="wheel") next.options=current.options;
            if (kind==="raffle") next.prize=current.prize;
            next.contentRevision=current.contentRevision;
          } else reject("無法執行這項操作。");
        }
        await save(cfg);
        if (action==="draw") emit("winner",{name:cfg.raffle.winner,prize:cfg.raffle.prize});
        return board();
      });
    }
  };
}
module.exports = {createLiveActivities,ActivityError,kinds};
