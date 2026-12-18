"use strict";
const { Router } = require("express");
const { getMongoDb } = require("../../adapters/mongo/createMongoClient");

const builtinIds = new Set(["game", "live", "obs", "discord", "operations", "website", "forwarder"]);
const statuses = new Set(["todo", "doing", "done"]);
const validId = id => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
const validText = (text, limit) => typeof text === "string" && text.trim().length > 0 && text.trim().length <= limit;
const badInput = res => res.status(400).json({ message: "請檢查輸入內容。" });

function linkUrl(raw) {
  if (!validText(raw, 2048)) return null;
  try {
    if (raw.startsWith("/") && !raw.startsWith("//")) {
      const local = new URL(raw, "https://local.invalid");
      if (local.origin === "https://local.invalid" && !local.pathname.startsWith("//")) return local.pathname + local.search + local.hash;
      return null;
    }
    const url = new URL(raw);
    if (url.protocol === "https:" && !url.username && !url.password && url.href.length <= 2048) return url.href;
  } catch { /* Invalid URL. */ }
  return null;
}

function createProjectRoutes(getDb = getMongoDb) {
  const router = Router();
  router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.adminActor?.role !== "owner") return res.sendStatus(401);
    if (req.method !== "GET" && (req.get("X-Admin-Projects") !== "1" || req.get("Sec-Fetch-Site") === "cross-site")) {
      return res.sendStatus(403);
    }
    next();
  });

  const collection = async () => (await getDb()).collection("adminProjects");
  async function ensureProject(projects, id, fields = {}) {
    await projects.updateOne({ _id: id }, {
      $setOnInsert: { ...fields, createdAt: new Date(), tasks: [], links: [] }
    }, { upsert: true });
  }
  router.get("/", async (_req, res, next) => {
    try {
      const projects = await collection();
      res.json({ projects: await projects.find({}).sort({ createdAt: 1, _id: 1 }).toArray() });
    } catch (error) { next(error); }
  });
  router.put("/:id", async (req, res, next) => {
    try {
      const { id } = req.params;
      const name = req.body?.name;
      if (!validId(id) || !validText(name, 60)) return badInput(res);
      await ensureProject(await collection(), id, { name: name.trim() });
      res.json({ id });
    } catch (error) { next(error); }
  });
  router.put("/:id/:kind/:entry", async (req, res, next) => {
    try {
      const { id, kind, entry } = req.params;
      const title = req.body?.title;
      if ((!builtinIds.has(id) && !validId(id)) || !validId(entry) || !validText(title, 120)) return badInput(res);
      const item = { id: entry, title: title.trim() };
      if (kind === "tasks") item.status = "todo";
      else if (kind === "links") {
        item.url = linkUrl(req.body.url);
        if (!item.url) return badInput(res);
      } else return badInput(res);

      const projects = await collection();
      if (builtinIds.has(id)) await ensureProject(projects, id);
      const result = await projects.updateOne({ _id: id, [kind + ".id"]: { $ne: entry } }, { $push: { [kind]: item } });
      if (!result.matchedCount && !await projects.findOne({ _id: id }, { projection: { _id: 1 } })) {
        return res.status(404).json({ message: "找不到專案。" });
      }
      res.json({ id: entry });
    } catch (error) { next(error); }
  });
  router.patch("/:id/links/:entry", async (req, res, next) => {
    try {
      const { id, entry } = req.params;
      const { title, url, previous } = req.body || {};
      const target = linkUrl(url);
      if ((!builtinIds.has(id) && !validId(id)) || !validId(entry) || !validText(title, 120)
        || !target || !validText(previous?.title, 120) || !validText(previous?.url, 2048)) return badInput(res);
      const projects = await collection();
      const result = await projects.updateOne(
        { _id: id, links: { $elemMatch: { id: entry, title: previous.title, url: previous.url } } },
        { $set: { "links.$.title": title.trim(), "links.$.url": target } }
      );
      if (!result.matchedCount) {
        const same = await projects.findOne({ _id: id, links: { $elemMatch: { id: entry, title: title.trim(), url: target } } }, { projection: { _id: 1 } });
        if (!same) return res.status(409).json({ message: "入口已變更，請重新整理後再編輯。" });
      }
      res.json({ id: entry });
    } catch (error) { next(error); }
  });
  router.patch("/:id/tasks/:entry", async (req, res, next) => {
    try {
      const { id, entry } = req.params;
      const { from, status } = req.body || {};
      if ((!builtinIds.has(id) && !validId(id)) || !validId(entry) || !statuses.has(from) || !statuses.has(status)) return badInput(res);
      const projects = await collection();
      const result = await projects.updateOne(
        { _id: id, tasks: { $elemMatch: { id: entry, status: from } } },
        { $set: { "tasks.$.status": status } }
      );
      if (!result.matchedCount) return res.status(409).json({ message: "待辦狀態已變更，請確認最新進度。" });
      res.json({ status });
    } catch (error) { next(error); }
  });
  return router;
}
module.exports = { createProjectRoutes };
