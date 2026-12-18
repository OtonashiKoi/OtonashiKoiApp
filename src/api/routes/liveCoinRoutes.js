"use strict";

const { catalog, winCoins, floatMinutes, fields } = require("../../services/chat/liveCoinCatalog");
const { SESSION_MS } = require("../../adapters/mongo/liveCoins");
const { createRateLimiter } = require("../netGuards");
const cfg = require("../../config");
const { offers } = require("../../adapters/mongo/liveTickets");
const { fishIdentity } = require("../../adapters/mongo/obsFishCharacters");
const BASE = "/api/live-coins";
const COOKIE = "live_fish_shop";
const cookieOptions = {httpOnly:true,secure:true,sameSite:"strict",path:BASE};
function secret(req) {
  return (req.headers.cookie || "").split(";").map(c => c.trim()).find(c => c.startsWith(COOKIE+"="))?.slice(COOKIE.length+1);
}
function registerLiveCoinRoutes(router, sc, school) {
  const repo = sc.liveCoins;
  router.use(BASE,(req,res,next) => {
    res.set("Cache-Control","no-store");
    if (req.method === "POST" && (req.header("X-Live-Shop") !== "1" || req.header("Sec-Fetch-Site") === "cross-site"))
      return res.sendStatus(403);
    next();
  });
  require("./liveActivityRoutes").registerLiveActivityRoutes(router,repo,school,secret);
  async function boundOwner(key) {
    const [platform,id]=key.split(":");
    if(fishIdentity(platform,id)!==key)return null;
    const bindings=sc.streamAccountBindingRepository;
    const rows=bindings.listFishBindings ? await bindings.listFishBindings(platform,id) : await bindings.listAll();
    const owners=new Set(rows.filter(row=>fishIdentity(row.platform,row.platformUserId)===key).map(row=>row.discordId));
    if(owners.size!==1)return null;
    const [owner]=owners;
    return owner && await sc.playerRepository.findByDiscordId(owner) ? owner : null;
  }
  async function ticketRequest(req,res,next){
    try{
      const session=await repo.session(secret(req));
      if(!session?.key)return res.status(401).json({message:"請先登入聊天室帳號。"});
      if(req.method==="GET")return res.json(await repo.tickets.status(await boundOwner(session.key),req.query.id));
      if(req.body?.key!==session.key)return res.status(409).json({message:"登入帳號已變更，請重新確認。"});
      res.json(await repo.tickets.buy(session.key,()=>boundOwner(session.key),req.body.id,req.body.quote));
    }catch(e){if(e.code==="LIVE_TICKET")return res.status(e.status).json({message:e.message});next(e);}
  }
  router.get(BASE+"/tickets",ticketRequest);
  router.post(BASE+"/tickets",ticketRequest);
  router.get(BASE,async (req,res,next) => {
    try {
      const s = await repo.session(secret(req));
      const fish = school?.fish?.get(s?.key);
      res.json({catalog,ticketOffers:offers,winCoins,floatMinutes,live:school?.broadcast.check() || false, channels:{
        youtube:cfg.streamMembership.bindYoutubeUrl,twitch:cfg.streamMembership.twitchChannel
      }, wallet:s?.key ? {...await repo.view(s.key),name:fish?.name || s.name,key:s.key,platform:s.key.split(":")[0],tier:fish?.tier || null,member:!!fish?.member} : null});
    } catch(e) { next(e); }
  });
  router.post(BASE+"/login",createRateLimiter({windowMs:60000,max:8}),async (req,res,next) => {
    try {
      const login = await repo.challenge();
      res.cookie(COOKIE,login.secret,{...cookieOptions,maxAge:SESSION_MS});
      res.json({command:"!直播金幣登入 "+login.code});
    } catch(e) { next(e); }
  });
  router.post(BASE+"/logout",async (req,res,next) => {
    try {
      await repo.logout(secret(req));
      res.clearCookie(COOKIE,cookieOptions).sendStatus(204);
    } catch(e) { next(e); }
  });
  router.post(BASE+"/outfit", async (req,res,next) => {
    try {
      const session = await repo.session(secret(req));
      if (!session?.key) return res.status(401).json({message:"請先驗證聊天室帳號。"});
      if (req.body?.key !== session.key) return res.status(409).json({message:"登入帳號已變更，請重新試穿。"});
      const wallet = await repo.applyOutfit(session.key,req.body.outfit,req.body.revision);
      school?.updateStyle(session.key,wallet);
      res.json(wallet);
    } catch(e) {
      if (e.message === "試穿資料不完整。") return res.status(400).json({message:e.message});
      if (["直播金幣不足。","穿戴資料已更新，請重新確認搭配。"].includes(e.message))
        return res.status(409).json({message:e.message});
      next(e);
    }
  });
  for (const action of ["redeem","equip"]) router.post(BASE+"/"+action, async (req,res,next) => {
    try {
      const session = await repo.session(secret(req));
      if (!session?.key) return res.status(401).json({message:"請先驗證聊天室帳號。"});
      const id = req.body?.id;
      if (!(action === "equip" && id === null) && !catalog.some(item => item.id === id))
        return res.status(400).json({message:"找不到這個兌換品。"});
      const category = req.body.category ?? "plate";
      if (id === null && !fields.has(category)) return res.status(400).json({message:"找不到這個裝備位置。"});
      const wallet = await repo[action](session.key,id,category);
      school?.updateStyle(session.key,wallet);
      res.json(wallet);
    } catch(e) {
      if (["直播金幣不足。","請先兌換這個商品。"].includes(e.message)) return res.status(409).json({message:e.message});
      next(e);
    }
  });
}
module.exports = { registerLiveCoinRoutes };
