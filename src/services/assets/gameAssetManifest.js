"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { getMongoDb } = require("../../adapters/mongo/createMongoClient");
const config = require("../../config");
const { attachCloudflareGameMedia } = require("./cloudflareGameMedia");
const hash = value => createHash("sha256").update(value).digest("hex");
const publicRoot = path.resolve(__dirname, "../../web/public");
const IMAGE = /\.(?:png|jpe?g|webp|gif|avif|svg)$/i;
const AUDIO = /\.(?:mp3|m4a|wav|ogg|aac)$/i;
const MEDIA_FIELDS = /^(?:imageUrl|imageThumbnailUrl|portrait|portraitThumbnail|advancedBossPortrait|avatarUrl|iconUrl|portraitUrl|portraitThumbnailUrl|backgroundUrl|background|cgUrl|voiceUrl|bgm|sfx|url)$/;
const isCollection = item => /collect/i.test(String(item.itemType || "")) || /^【圖片】/.test(String(item.name || ""));
// Retained job-master definitions are not part of the currently available game.
const isUnreleasedJobMaster = doc => /^(?:npc-)?master-(?:swordsman|warrior|dwarf-warrior|rogue|mage|healer|archer|tactician|bard|barrier-mage|gambler)$/.test(String(doc.id || ""));

function mediaUrls(value, output = []) {
  if (!value || typeof value !== "object") return output;
  for (const [key, child] of Object.entries(value)) {
    if (typeof child === "string" && /^(?:https?:\/\/|\/)/.test(child)
      && (MEDIA_FIELDS.test(key) || IMAGE.test(child.split(/[?#]/)[0]))) output.push(child);
    else if (child && typeof child === "object") mediaUrls(child, output);
  }
  return output;
}

function canonicalMedia(source, manifest, origin) {
  const plain = source.replace(/[?#].*$/, "");
  const aliases = manifest.itemArtAliases || {};
  const localPath = plain.replace(origin, "");
  const alias = aliases[source] || aliases[plain] || aliases[localPath];
  const url = new URL(alias || source, origin);
  if (url.username || url.password || !["https:", "http:"].includes(url.protocol)) return null;
  if (url.origin !== origin && !["res.cloudinary.com", "d8j0ntlcm91z4.cloudfront.net"].includes(url.hostname)) return null;
  if (url.origin === origin && /^\/(?:api|admin|auth)(?:\/|$)/.test(url.pathname)) return null;
  if (url.origin === origin && url.pathname.startsWith("/uploads/items/") && manifest.itemArtRevision) {
    url.searchParams.set("art", manifest.itemArtRevision);
  }
  if (!IMAGE.test(url.pathname) && !AUDIO.test(url.pathname)) return null;
  url.hash = "";
  return { url: url.origin === origin ? url.pathname + url.search : url.href, kind: AUDIO.test(url.pathname) ? "audio" : "image" };
}

async function buildCatalogAssets({ items, documents, manifest, origin, readLocal = async () => null }) {
  const excluded = new Set(items.filter(isCollection).flatMap(item => mediaUrls(item))
    .map(source => { try { return canonicalMedia(source, manifest, origin)?.url; } catch { return null; } }).filter(Boolean));
  const assets = new Map();
  const unavailable = new Set();
  for (const doc of [...items.filter(item => !isCollection(item)), ...documents.filter(doc => !isUnreleasedJobMaster(doc))]) {
    for (const source of mediaUrls(doc)) {
      let media;
      try { media = canonicalMedia(source, manifest, origin); } catch { continue; }
      if (!media || excluded.has(media.url) || assets.has(media.url)) continue;
      const local = media.url.startsWith("/") ? await readLocal(media.url) : null;
      if (local?.missing) { unavailable.add(media.url); continue; }
      assets.set(media.url, { ...media, bytes: local?.bytes || 0,
        revision: local?.revision || hash(media.url + ":" + String(doc.updatedAt || doc.createdAt || "catalog-v1")),
        integrity: Boolean(local), source: "catalog" });
    }
  }
  return { assets: [...assets.values()], excluded: [...excluded], unavailable: [...unavailable] };
}

let cached;
let pending;
async function getSharedManifest(serviceContext, releasePath) {
  const release = releasePath;
  const realRelease = await fs.realpath(release);
  if (cached?.release === realRelease && cached.expires > Date.now()) return cached.value;
  if (pending?.release === realRelease) return pending.promise;
  const promise = (async () => {
    const manifest = JSON.parse(await fs.readFile(path.join(realRelease, "game-assets.json"), "utf8"));
    const db = await getMongoDb();
    const [items, monsters, pets, npcs, chapters, storyAssets, offers, bossConfigs] = await Promise.all([
      serviceContext.itemRepository.findAll(), serviceContext.monsterRepository.findAll(), serviceContext.petRepository.findAll(),
      serviceContext.storyRepository.listNpcs(), serviceContext.storyRepository.listChapters(), db.collection("storyAssets").find({}).toArray(),
      serviceContext.shopRepository.findAll(), db.collection("worldBossConfig").find({}).toArray(),
    ]);
    const origin = new URL(config.api.publicBaseUrl || "https://otonashikoi.org").origin;
    const readLocal = async url => {
      const pathname = decodeURIComponent(new URL(url, origin).pathname);
      const localPath = pathname.startsWith("/static/") ? pathname.slice(7) : pathname;
      const file = path.resolve(publicRoot, "." + localPath);
      if (!file.startsWith(publicRoot + path.sep) || file.includes(`${path.sep}archive${path.sep}`)) return null;
      for (const candidate of [file, path.resolve(realRelease, "." + localPath)]) {
        try { const bytes = await fs.readFile(candidate); return { bytes: bytes.length, revision: hash(bytes) }; } catch { /* Try the active SPA release. */ }
      }
      return { missing: true };
    };
    const collectibleIds = new Set(items.filter(isCollection).map(item => item.id));
    const publicOffers = [];
    const privateOffers = new Map();
    for (const offer of offers.filter(offer => offer.enabled)) {
      if (collectibleIds.has(offer.itemLibraryId) || isCollection(offer)) {
        const group = privateOffers.get(offer.itemLibraryId) || [];
        group.push(offer);
        privateOffers.set(offer.itemLibraryId, group);
      } else publicOffers.push(offer);
    }
    const catalogItems = items.map(item => privateOffers.has(item.id) ? {...item, offers:privateOffers.get(item.id)} : item);
    const catalog = await buildCatalogAssets({ items:catalogItems, documents: [...monsters, ...pets, ...npcs, ...chapters, ...storyAssets, ...bossConfigs, ...publicOffers, ...require("../../shared/ownedCompanions").CATALOG,
      require("../companion/skillPlans.json"),
      {imageUrl:"/static/striped-fish/fish-swim.png", portraitUrl:"/static/item-art/generated/2026-08-01/monster-card-island-turtle.png"}], manifest, origin, readLocal });
    // Runtime artwork also includes paths composed by the battle, pet and companion UIs.
    async function addDirectory(directory) {
      for (const file of await fs.readdir(path.join(publicRoot, directory), {withFileTypes:true})) {
        if (file.name.startsWith(".") || file.name === "archive") continue;
        const relative = directory + "/" + file.name;
        if (file.isDirectory()) { await addDirectory(relative); continue; }
        if (!file.isFile() || !IMAGE.test(file.name)) continue;
        const media = canonicalMedia("/" + relative, manifest, origin);
        if (!media || catalog.excluded.includes(media.url)) continue;
        const local = await readLocal(media.url);
        if (local && !local.missing) catalog.assets.push({...media, ...local, integrity:true, source:"catalog"});
      }
    }
    for (const directory of ["uploads/zones","uploads/companion-skills","uploads/fx","uploads/pets","uploads/monsters","uploads/items/summon","uploads/story-npcs","uploads/monster-card-habitats"]) await addDirectory(directory);
    const entries = new Map([...manifest.assets, ...catalog.assets].filter(asset => !catalog.excluded.includes(asset.url)).map(asset => [asset.url, asset]));
    const delivery = await attachCloudflareGameMedia([...entries.values()].sort((a, b) => a.url.localeCompare(b.url)));
    const assets = delivery.assets;
    const value = { version: hash(JSON.stringify(assets)), assets, totalBytes: assets.reduce((sum, asset) => sum + asset.bytes, 0),
      excludedCollections: true, workerRevision: manifest.workerRevision,
      ...(delivery.delivery ? { delivery: delivery.delivery, cdnOrigin: delivery.cdnOrigin } : {}),
      unavailableAssets: [...new Set([...catalog.unavailable, ...delivery.unavailable])] };
    const collections = new Map();
    for (const item of catalogItems.filter(isCollection)) {
      const prepared = await buildCatalogAssets({items:[], documents:[item], manifest, origin, readLocal});
      collections.set(item.id, prepared);
    }
    const shared = {value, collections};
    cached = { release: realRelease, expires: Date.now() + 60_000, value:shared };
    return shared;
  })();
  pending = { release: realRelease, promise };
  try { return await promise; } finally { if (pending?.promise === promise) pending = null; }
}

async function getGameAssetManifest(serviceContext, { releasePath = path.join(publicRoot, ".app-current"), playerId } = {}) {
  const {value, collections} = await getSharedManifest(serviceContext, releasePath);
  if (!playerId) return value;
  const progress = await serviceContext.progressRepository.findByPlayerId(playerId);
  const ownedIds = new Set((progress?.inventory || []).map(item => item.itemId));
  const owned = [...ownedIds].map(id => collections.get(id)).filter(Boolean);
  if (!owned.length) return {...value, ownedCollectionIds:[]};
  const delivery = await attachCloudflareGameMedia(owned.flatMap(item => item.assets));
  const assets = [...new Map([...value.assets,...delivery.assets].map(asset=>[asset.url,asset])).values()];
  const unavailableAssets = [...new Set([...value.unavailableAssets,...owned.flatMap(item=>item.unavailable),...delivery.unavailable])];
  return {...value, ownedCollectionIds:[...ownedIds].filter(id=>collections.has(id)).sort(), assets, unavailableAssets, version:hash(JSON.stringify([assets,unavailableAssets])), totalBytes:assets.reduce((sum,a)=>sum+a.bytes,0)};
}

module.exports = { getGameAssetManifest, buildCatalogAssets, canonicalMedia, isCollection };
