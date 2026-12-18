window.obsSources = (() => {
  "use strict";
  const sources={
    poll:{name:"直播投票票數",path:"live-coins/poll.html",summary:"顯示當輪題目、各選項得票與百分比。"},
    billboard:{name:"魚缸大字留言",path:"striped-fish/index.html",summary:"在魚缸內滿版播放觀眾購買的文字。"},
    wheel:{name:"直播金幣轉盤",path:"live-coins/effects.html?view=wheel",summary:"播放觀眾的轉盤與轉出特效。"},
    raffle:{name:"抽獎中獎者",path:"live-coins/raffle.html?obs=1",summary:"持續顯示本輪中獎者，直到開始新一輪。"},
    queue:{name:"直播金幣排隊",path:"live-coins/effects.html?view=queue",summary:"輪播等候名單並顯示叫號。"}
  };
  const field = (key, label, type, options = {}) => ({ key, label, type, ...options });
  const categories = ["聊天室", "彈幕與跑馬燈", "魚缸", "直播金幣活動", "場景與排隊", "OneComme 本機聊天室"];
  const OVERLAYS = [
    ...Object.entries(sources).filter(([kind])=>kind!=="billboard").map(([kind,source])=>({
      ...source,category:"直播金幣活動",id:"live-coin-"+kind,size:"1280 × 720",fixed:true,preview:{preview:"1"},fixedNote:"預覽使用示範資料。"
    })),
    {
      category: "聊天室", id: "chat", name: "RO 銀藍聊天室（預設）", path: "chat.html", size: "420 × 900", summary: "完整 OBS 聊天室，包含會員階級與遊戲綁定樣式。",
      fields: [],
      preview: { preview: "1" }, previewHint: "預覽使用示範留言；正式來源同樣免金鑰。"
    },
    {
      category: "聊天室", id: "chat-pixel", name: "寶可夢像素聊天室", path: "chat.html?theme=pixel", size: "404 × 358", fixed: true,
      summary: "像素留言框顯示樂園等級、會員與稱號。",
      preview: { preview: "1" }, fixedNote: "使用透明瀏覽器來源，自訂 CSS 留白即可套用會員與賽季外框。"
    },
    {
      category: "聊天室", id: "chat-mahjong", name: "麻將聊天室", path: "chat.html?theme=mahjong", size: "404 × 358", fixed: true,
      summary: "象牙牌面顯示樂園等級、會員位階與稱號。", preview: { preview: "1" },
      fixedNote: "自訂 CSS 留白即可使用牌桌樣式。"
    },
    {
      category: "聊天室", id: "chat-shogi", name: "將棋聊天室", path: "chat.html?theme=shogi", size: "404 × 358", fixed: true,
      summary: "木紋棋駒與棋盤留言框，顯示樂園等級、會員和稱號。",
      preview: { preview: "1" }, fixedNote: "透明瀏覽器來源，自訂 CSS 留白即可。"
    },
    { category: "魚缸", id: "fish-arrival",name:"魚缸・全螢幕敵人登場",path:"striped-fish/index.html?layer=alert",size:"1920 × 1080",fixed:true,
      summary:"置於場景最上層。與魚缸同場遇怪時出現，平時透明。",preview:{preview:"1"},fixedNote:"使用獨立全螢幕警示時，魚缸本體可將登場警示設為「由獨立來源播放」。" },
    {
      category: "魚缸", id: "striped-fish", name: "黃紫條紋魚", path: "striped-fish/index.html", size: "960 × 250",
      summary: "960 × 250 共用魚缸。播放戰鬥、寶箱、直播通知、投票、轉盤、抽獎及排隊。背景可選透明或流動珊瑚礁。",
      fields: [field("intro", "登場警示", "select", {default:"on",omitDefault:true,choices:[["on","魚缸內播放"],["off","由獨立來源播放"]]}), field("background", "魚缸背景", "select", { default:"clear", omitDefault:true, choices:[["clear","透明"],["reef","流動珊瑚礁"]] }), field("boss", "地圖怪物遭遇", "select", { default: "on", omitDefault: true, choices: [["on", "隨機出現"], ["off", "關閉"]] }),
        field("volume","提醒音量","select",{default:"75",omitDefault:true,choices:[["0","靜音"],["25","很輕（25%）"],["45","柔和（45%）"],["70","70%"],["75","清楚（預設 75%）"],["100","原音量（100%）"]]}),
        field("crown", "皇冠起始位階", "select", { default: "A", choices: [["C", "鯉民（C）"], ["B", "鯉長（B）"], ["A", "鯉市長（A）"], ["S", "S 級"], ["SS", "SS 級"]] })],
      preview: { preview: "1", soundcheck:"1" }, previewHint: "點「試聽提示音」可確認提醒音量。預覽會示範留言與戰鬥。可在 OBS 的「互動」視窗按 B 演練一場。"
    },
    {
      category: "彈幕與跑馬燈", id: "chat-danmaku", name: "聊天彈幕", path: "chat-danmaku.html", size: "1920 × 1080", summary: "由右向左飛過畫面的遊戲聊天室彈幕。",
      fields: []
    },
    {
      category: "彈幕與跑馬燈", id: "chat-marquee", name: "聊天跑馬燈", path: "chat-marquee.html", size: "1920 × 140", summary: "每有新留言就向左推進一格的橫向留言列。",
      fields: []
    },
    { category: "彈幕與跑馬燈", id: "danmaku", name: "彈幕強化版", path: "danmaku.html", size: "1920 × 1080", summary: "直接連接同一台電腦上的 OneComme，依會員身分替彈幕上色。", fixed: true, fixedNote: "此來源使用固定樣式，並需在 OBS 電腦上啟動 OneComme。" },
    {
      category: "場景與排隊", id: "mahjong", name: "麻將排隊框", path: "mahjong.html", size: "420 × 900", summary: "直播麻將排隊名單；一般顯示不需密碼。",
      fields: [field("key", "主持操作密碼（選填）", "password", { sensitive: true, placeholder: "需要拖曳或移除名單時才填" })],
      previewHint: "不填密碼仍可正常顯示；只有主持操作需要密碼。"
    },
    {
      category: "場景與排隊", id: "loading", name: "載入頁", path: "loading.html", size: "1920 × 1080", summary: "紫藤風格的轉場與等待畫面。",
      fields: [
        field("text", "主標題", "text", { placeholder: "預設：LOADING" }),
        field("sub", "副標題", "text", { placeholder: "預設：please wait a moment" }),
        field("bg", "顯示內建背景", "checkbox", { default: true, falseValue: "0" })
      ]
    },
    {
      category: "直播金幣活動", id: "live-coin-effects", name: "綜合互動效果", path: "live-coins/effects.html",
      size: "1280 × 720", fixed: true, summary: "在同一個來源播放轉盤、叫號等互動。", preview: {preview: "1"}, fixedNote: "預覽使用示範資料。"
    },
    ...[
      ["onecomme-basic", "Basic 基本聊天室", "preset/basic"],
      ["onecomme-slim", "Slim 精簡聊天室", "preset/slim"],
      ["onecomme-mahjong", "雀魂聊天室（本機模板）", "custom/otonashi-mahjong-chat"]
    ].map(([id, name, template]) => ({
      category: "OneComme 本機聊天室", id, name, local: true, path: `/templates/${template}/index.html`,
      size: "依場景調整", fixed: true, summary: "從 OBS 電腦上的 OneComme 讀取即時留言。",
      fixedNote: "請在執行 OneComme 的直播電腦上開啟，收到留言時顯示。"
    }))
  ];


  function overlayById(id) { return OVERLAYS.find((item) => item.id === id); }
  function overlayStorageKey(id) { return `studio_obs_settings_${id}_v1`; }
  function loadOverlayValues(def) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(overlayStorageKey(def.id)) || "{}"); } catch (_) {}
    return Object.fromEntries((def.fields || []).map((item) => [item.key, item.sensitive ? item.default ?? "" : saved[item.key] ?? item.default ?? (item.type === "checkbox" ? false : "")]));
  }
  function saveOverlayValues(def, values) {
    const safe = {};
    (def.fields || []).forEach((item) => { if (!item.sensitive && !item.previewOnly) safe[item.key] = values[item.key]; });
    localStorage.setItem(overlayStorageKey(def.id), JSON.stringify(safe));
  }
  function buildOverlayUrl(def, values = {}, preview = false) {
    const url = def.local
      ? new URL(def.path, "http://127.0.0.1:11180")
      : new URL(`/static/${def.path}`, location.origin);
    (def.fields || []).forEach((item) => {
      if (item.previewOnly && !preview) return;
      const value = values[item.key];
      if (item.type === "checkbox") {
        if (value && item.trueValue != null) url.searchParams.set(item.key, item.trueValue);
        if (!value && item.falseValue != null) url.searchParams.set(item.key, item.falseValue);
        return;
      }
      if (item.type === "checks") {
        if (Array.isArray(value) && value.length) url.searchParams.set(item.key, value.join(","));
        return;
      }
      if (value === "" || value == null || (item.omitDefault && String(value) === String(item.default))) return;
      url.searchParams.set(item.key, String(value));
    });
    if (preview) Object.entries(def.preview || {}).forEach(([key, value]) => url.searchParams.set(key, value));
    return url.toString();
  }
  return { activities: sources, categories, OVERLAYS, overlayById, loadOverlayValues, saveOverlayValues, buildOverlayUrl };
})();
