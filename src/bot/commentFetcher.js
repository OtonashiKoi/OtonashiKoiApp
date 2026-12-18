// OneComme WebSocket 連線器
// 連接 OneComme 並將留言推播到外部 onComment 回呼
// ------------------------------------------------

const WebSocket = require("ws");

const ONECOMME_WS_URL = process.env.ONECOMME_WS_URL || "ws://127.0.0.1:11180/sub";
const RECONNECT_DELAY_MS = 5000;
const LOG_TEXT_LIMIT = 120;

function compactLogText(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (text.length <= LOG_TEXT_LIMIT) return text;
  return `${text.slice(0, LOG_TEXT_LIMIT)}...`;
}

function resolveCommentService(wrapper, data) {
  const explicit = String(data?.service || wrapper?.service || "").trim().toLowerCase();
  if (explicit) return explicit;

  const userId = String(data?.userId || "").trim().toLowerCase();
  if (userId.startsWith("tw-") || userId.startsWith("twitch-")) return "twitch";
  if (userId.startsWith("yt-") || userId.startsWith("youtube-") || userId.startsWith("uc")) return "youtube";
  return "unknown";
}

function parseCommentTimestamp(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value < 1e12 ? value * 1000 : value;
  }
  const raw = String(value || "").trim();
  if (!raw) return NaN;
  if (/^\d+$/.test(raw)) {
    const numeric = Number(raw);
    if (Number.isFinite(numeric)) return numeric < 1e12 ? numeric * 1000 : numeric;
  }
  return Date.parse(raw);
}

// OneComme meta 觀看數欄位名各平台/版本可能不同，容錯抓取
function pickNumber(...vals) {
  for (const v of vals) {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return null;
}
// 從 OneComme 一個「直播枠」物件抽出觀看數。
// 相容兩種來源：REST /api/services 的 service 物件(有 .meta)、WS meta 的 data({type, service})。
// 實測欄位：service.meta.viewer / service.meta.isLive / service.meta.upVote(讚) / service.name。
function extractViewerInfo(o) {
  if (!o || typeof o !== "object") return null;
  const svc = (o.service && typeof o.service === "object") ? o.service : o;
  const meta = svc.meta || o.meta || {};
  const viewer = pickNumber(meta.viewer, meta.viewers, meta.viewCount, svc.viewer, o.viewer);
  const likes = pickNumber(meta.upVote, meta.likes, meta.like);
  const isLive = meta.isLive === true;
  const service = o.type || svc.name || meta.service || null; // "twitch"/"youtube" 或 "#TWITCH"
  const id = svc.id || o.id || meta.id || null;
  // 平台判定：枠名(#TWITCH 等)不可靠，優先用直播枠 url 判 youtube / twitch
  // meta.url 通常是當場 YouTube watch?v=...；svc.url 則可能只是頻道首頁。
  // 廣播開台通知時優先使用當場網址，同時保留其他網址作平台判定。
  const liveUrl = String(meta.url || svc.url || o.url || "").trim();
  const urlHint = `${liveUrl} ${String(svc.url || "")} ${String(o.url || "")}`.toLowerCase();
  let platform = null;
  if (/youtube\.com|youtu\.be/.test(urlHint)) platform = "youtube";
  else if (/twitch\.tv/.test(urlHint)) platform = "twitch";
  if (!platform) {
    const hint = String(o.type || svc.name || "").toLowerCase();
    if (hint.indexOf("youtube") >= 0 || hint.indexOf("yt") >= 0) platform = "youtube";
    else if (hint.indexOf("twitch") >= 0) platform = "twitch";
  }
  // 直播標題：辨識「永久看板/打卡枠」(標題含 看板/打卡專用)，這種枠 isLive 可能永遠 true，不算真的開台
  const title = String(meta.title || svc.title || o.title || "").slice(0, 200);
  // 開始時間(ms)：預約枠/待機室的 startTime 在未來，這種枠 isLive 會忽真忽假，不算真的開台
  const startTime = pickNumber(meta.startTime, svc.startTime, o.startTime);
  // 有平台就保留(即使 Twitch 沒回同接數，也讓它帶 0 進來，overlay 才能常駐顯示)
  if (viewer == null && likes == null && !platform) return null;
  return { service, platform, id, url: liveUrl, viewer, likes, isLive, title, startTime };
}

// REST 輪詢：直接讀 OneComme /api/services（schema 已確認，比 WS meta 可靠）
const ONECOMME_API_BASE = process.env.ONECOMME_API_BASE || "http://127.0.0.1:11180";
async function pollServicesOnce(onMeta) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`${ONECOMME_API_BASE}/api/services`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return;
    const services = await res.json();
    if (!Array.isArray(services)) return;
    require("../services/stream/fishBroadcast").fishBroadcast.update(services);
    for (const svc of services) {
      const info = extractViewerInfo(svc);
      // 有同接數、或至少判得出平台(Twitch 常無同接數)就更新，讓 overlay 能常駐顯示各平台
      if (info && (info.viewer != null || info.platform)) { try { onMeta(info); } catch (_) { /* noop */ } }
    }
  } catch (_) { /* OneComme 未開/沒開台，靜默略過 */ }
}
function startViewerPoller(onMeta, intervalMs = 20_000) {
  if (typeof onMeta !== "function") return null;
  pollServicesOnce(onMeta);
  const timer = setInterval(() => pollServicesOnce(onMeta), intervalMs);
  timer.unref?.();
  return timer;
}

let _metaRawLogged = false;

/**
 * 啟動 OneComme WebSocket 監聽
 * @param {(comment: {name: string, text: string, service: string, raw: object}) => void} onComment
 * @param {(meta: {service: string|null, id: string|null, viewer: number|null, likes: number|null, raw: object}) => void} [onMeta] 觀看數/直播枠資訊回呼
 */
function startFetcher(onComment, onMeta) {
  console.log("[OneComme] 嘗試連線至：", ONECOMME_WS_URL);
  const connectedAt = Date.now();

  const url = new URL(ONECOMME_WS_URL);
  const defaultTopics = url.pathname.endsWith("/remote") ? "all" : "comments,deleted,clear,meta";
  const topics = new Set((url.searchParams.get("p") || defaultTopics).split(","));
  for (const topic of ["systemComment","events"]) topics.add(topic);
  url.searchParams.set("p",[...topics].join(","));
  const ws = new WebSocket(url);

  ws.on("open", () => {
    console.log("[OneComme] 🟢 連線成功，開始監聽留言...");
  });

  ws.on("message", (rawData) => {
    try {
      const payload = JSON.parse(rawData);
      // An opening chat can arrive before the next 20-second REST poll.
      const liveServices = payload.type === "meta" ? [payload.data?.service] :
        payload.type === "connected" && Array.isArray(payload.data?.services) ? payload.data.services : [];
      const updates = liveServices.filter(s => s?.url && typeof s.meta?.isLive === "boolean");
      if (updates.length) require("../services/stream/fishBroadcast").fishBroadcast.update(updates, Date.now(), true);
      for (const raid of require("../services/chat/oneCommeRaids").readRaids(payload)) {
        const stamp = parseCommentTimestamp(raid.timestamp);
        if (!Number.isFinite(stamp) || Math.abs(Date.now()-stamp) < 60000)
          require("../services/chat/chatOverlayHub").broadcastRaid(raid);
      }
      if (payload.type==="events") {
        const rows=payload.data?.events ?? payload.data;
        for (const row of Array.isArray(rows)?rows:[rows]) {
          if (!row?.event || !row.service?.id || !row.user || ["raid","redirect"].includes(row.event.kind)) continue;
          const stamp=parseCommentTimestamp(row.timestamp);
          if (Number.isFinite(stamp) && Math.abs(Date.now()-stamp)>60000) continue;
          const raw={...row,...row.user,service:row.serviceType,_onecommeEventType:"events",_onecommeServiceId:row.service.id};
          require("../services/chat/chatOverlayHub").publishNotice(require("../services/chat/fishNotices").chatNotice(raw));
        }
      }
      const batch = payload.data?.comments ?? (payload.type === "comments" ? payload.data : null);
      const comments = Array.isArray(batch) ? batch : [];

      if (comments.length > 0) {
        let handledCount = 0;
        for (const c of comments) {
          const d = c.data;
          if (!d) continue;
          const ts = parseCommentTimestamp(d.timestamp || d.createdAt);
          const isHistory = payload.type !== "comments" && Number.isFinite(ts) && ts < connectedAt - 30_000;
          const service = resolveCommentService(c, d);

          const comment = {
            id: d.id || "",
            name: d.displayName || d.name || "未知用戶",
            userId: d.userId || "",
            text: d.comment || "",
            service,
            raw: {
              ...d,
              service,
              _onecommeServiceId: c.id || null,
              _onecommeServiceName: c.name || null,
              _onecommeEventType: payload.type,
              _onecommeReplay: !!(c.meta?.isStreak || c.meta?.isUpdate || (Number.isFinite(ts) && ts < Date.now()-60000)),
              _onecommeHistory: isHistory
            }
          };

          if (typeof onComment === "function") {
            onComment(comment);
            handledCount += 1;
          }

          if (payload.type === "comments") {
            const text = compactLogText(comment.text);
            console.log(`[OneComme] ${comment.service} ${comment.name}: ${text || "(空白留言)"}`);
          }
        }
        if (payload.type === "comments") {
          console.log(`[OneComme] 收到留言 ${handledCount} 則`);
        }
      }

      // ── 觀看數 / 直播枠資訊（meta）──
      // OneComme 會週期性推 meta（同時視聴者數、按讚數）。留言封包不帶，這裡另接。
      if (typeof onMeta === "function") {
        // 可能出現在：type=meta 的 data；或 connected/services 的清單裡
        const metaCandidates = [];
        if (payload.type === "meta" && payload.data) metaCandidates.push(payload.data);
        const svcList = payload.data?.services || payload.data?.meta || null;
        if (Array.isArray(svcList)) metaCandidates.push(...svcList);
        else if (svcList && typeof svcList === "object") metaCandidates.push(svcList);

        if ((payload.type === "meta" || (payload.type === "connected" && metaCandidates.length)) && !_metaRawLogged) {
          _metaRawLogged = true;
          console.log("[OneComme] 首次 meta 原始封包（供確認欄位）：", compactLogText(JSON.stringify(payload).slice(0, 600)));
        }
        for (const cand of metaCandidates) {
          const info = extractViewerInfo(cand);
          if (info?.id && (cand.service?.meta || cand.meta || cand).isLive === false)
            require("../services/stream/fishBroadcast").fishBroadcast.ended(info.id);
          if (info && info.viewer != null) {
            try { onMeta({ ...info, raw: cand }); } catch (_) { /* noop */ }
          }
        }
      }
    } catch (_) {
      // 忽略心跳包或格式錯誤
    }
  });

  ws.on("error", (err) => {
    console.error("[OneComme] 🔴 連線錯誤：", err.message);
  });

  ws.on("close", () => {
    console.log(`[OneComme] 🟡 連線中斷，${RECONNECT_DELAY_MS / 1000} 秒後重連...`);
    setTimeout(() => startFetcher(onComment, onMeta), RECONNECT_DELAY_MS);
  });
}

module.exports = {
  startFetcher,
  startViewerPoller,
  pollServicesOnce,
  resolveCommentService,
  parseCommentTimestamp
};
