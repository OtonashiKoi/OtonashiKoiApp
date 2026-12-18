"use strict";

const {ActivityError} = require("../../adapters/mongo/liveActivities");
const base = "/api/live-coins/activities", admin = "/admin/live-activities";
function registerLiveActivityRoutes(router,repo,school,secret) {
  const activities = repo.activities;
  const run = handler => async (req,res,next) => {
    try { await handler(req,res); }
    catch(e) { if(e instanceof ActivityError) res.status(409).json({message:e.message}); else next(e); }
  };
  router.get(base,run(async(req,res)=>{
    const s = await repo.session(secret(req));
    const board = await activities.board();
    const live = !!school?.broadcast.check(), present = !!s?.key && school.present(s.key);
    const mine = s?.key ? await activities.mine(s.key) : {};
    if (mine.billboard && mine.billboard.at<school?.broadcast.lastEndedAt) mine.billboard={id:mine.billboard.id};
    const {enabled,wheel,raffle,queue,billboard,poll,wheelResults,raffleCount}=board;
    res.json({now:Date.now(),board:{enabled,wheel,raffle,queue,billboard,poll,wheelResults,raffleCount},live,present,key:s?.key || null,mine,chest:live ? school?.currentChest() : null});
  }));
  router.post(base,run(async(req,res)=>{
    const s = await repo.session(secret(req));
    if (!s?.key) return res.status(401).json({message:"請先登入聊天室帳號。"});
    if (req.body?.key!==s.key) return res.status(409).json({message:"帳號已變更，請重新確認。"});
    if (req.body.kind === "chest") {
      const receipt = await activities.voteChest(s, req.body, () => school?.present(s.key) && school.currentChest());
      school?.noteChestVote?.(receipt.round,s.key,receipt.choice);
      return res.json({receipt});
    }
    const receipt = await activities.join(req.body.kind,req.body.round,s,()=>!!school?.present(s.key),req.body,school?.broadcast.lastEndedAt);
    res.json({receipt});
  }));
  router.get(base+"/billboard",run(async(_req,res)=>{
    res.set("Cache-Control","no-store");
    const live=!!school?.broadcast.check();
    const slots=live ? await activities.schedule(school.broadcast.lastEndedAt) : [];
    res.json({now:Date.now(),slots:slots.map(({id,name,message,colors,startsAt,endsAt})=>({id,name,message,colors,startsAt,endsAt}))});
  }));
  router.get(base+"/poll",run(async(_req,res)=>{
    const {enabled,poll,pollVotes}=await activities.board();
    res.set("Cache-Control","no-store").json({live:!!school?.broadcast.check(),open:enabled && poll.open,
      question:poll.question,options:poll.options,votes:pollVotes});
  }));
  router.get(base+"/display",run(async(req,res)=>{
    const after = Number(req.query.after);
    const board = await activities.board();
    const feed = activities.feed(Number.isSafeInteger(after) && after>=0 ? after : Infinity);
    const live=!!school?.broadcast.check();
    const waiting=live ? board.waiting : [];
    const events=live ? feed.events.map(({seq,kind,name,result,queueName,options,prize})=>({seq,kind,name,result,queueName,options,prize})) : [];
    const tank=req.query.tank==="1";
    const poll=tank && live ? await activities.tankPoll() : null;
    res.json({...(tank?{poll}:{}),live,queueName:board.queue.queueName,waiting:waiting.map(r=>r.name),waitingPurposes:waiting.map(r=>r.queueName),
      prize:board.raffle.prize,raffleCount:board.raffleCount,winner:board.raffle.winner || null,drawnAt:board.raffle.drawnAt || null,...feed,events});
  }));
  router.use(admin,(req,res,next)=>{
    res.set("Cache-Control","no-store");
    if (!req.adminActor || req.adminActor.role!=="owner") return res.sendStatus(401);
    if(req.method==="POST" && (req.header("X-Live-Shop")!=="1" || req.header("Sec-Fetch-Site")==="cross-site")) return res.sendStatus(403);
    next();
  });
  router.get(admin+"/queue",run(async(req,res)=>res.json({data:await activities.roster()})));
  router.get(admin,run(async(req,res)=>res.json({data:await activities.board()})));
  router.post(admin,run(async(req,res)=>res.json({data:await activities.manage(req.body || {})})));
}
module.exports = {registerLiveActivityRoutes};
