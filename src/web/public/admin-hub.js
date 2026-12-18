(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const list = byId("hub-list");
  const work = byId("hub-work");
  const search = byId("hub-search");
  const states = { todo: "待處理", doing: "進行中", done: "已完成" };
  const builtins = [
    ["game", "音無樂園", "玩家、道具、怪物與遊戲商城", "#9cccae"],
    ["live", "直播營運", "直播金幣、活動設定與名單", "#e3bb87"],
    ["obs", "OBS 來源庫", "聊天室、魚缸與直播活動畫面", "#8fc6d7"],
    ["discord", "Discord 小幫手", "解卦工作台與頻道版位", "#b8a7da"],
    ["operations", "系統營運", "權限、維護與操作紀錄", "#9ebdd4"],
    ["website", "音無官方網站", "官網內容與發布", "#c8aaab"],
    ["forwarder", "Threads 轉發", "Threads 貼文轉發到 Discord", "#bfbaa0"]
  ];
  const destinations = [];
  const sectionButtons = new Map();
  const projectsForSection = {
    layout: "discord", access: "operations", ops: "operations", log: "operations",
    wheel: "live", "stream-records": "live"
  };
  for (const group of document.querySelectorAll(".sidebar-nav .nav-group")) {
    const category = group.querySelector(".nav-group-toggle span").textContent;
    for (const button of group.querySelectorAll("button[data-target]:not([hidden])")) {
      const section = button.dataset.target;
      const panel = byId(section);
      if (!panel || panel.hidden || section === "section-auth") continue;
      const project = projectsForSection[section.slice(8)] || "game";
      sectionButtons.set(section, button);
      const keywords = [...panel.querySelectorAll("h2,h3,h4,legend")].map(h => h.textContent.trim()).join(" ");
      destinations.push({ project, category, title: button.textContent.trim(), url: "#" + section, keywords: [keywords, ...[...panel.querySelectorAll("button[id]")].map(b => b.textContent.trim()).filter(t => /新增|上架/.test(t))].join(" ") });
    }
  }
  function add(project, category, title, url, keywords = "") {
    destinations.push({ project, category, title, url, keywords });
  }
  const studioGroups = {
    "直播金幣活動": { poll: "投票設定與票價", wheel: "金幣轉盤設定", raffle: "抽獎設定與開獎", queue: "排隊設定與叫號", billboard: "魚缸大字留言設定" },
    "直播管理": { dashboard: "直播總覽", audience: "觀眾與會員", revenue: "斗內與里程碑", settings: "直播規則", interaction: "遊戲連動", koi: "戀雀預測", worldboss: "世界王監控" }
  };
  for (const [category, views] of Object.entries(studioGroups)) {
    for (const [view, name] of Object.entries(views)) add("live", category, name, "/studio#" + view);
  }
  add("live", "名單與商店", "抽獎中獎名單", "/static/live-coins/raffle.html");
  add("live", "直播管理", "開台檢查、警報測試與直播公告", "/static/live.html");
  add("live", "名單與商店", "主播排隊名單", "/static/live-coins/queue.html");
  add("live", "名單與商店", "觀眾直播金幣商城", "/static/live-coins/index.html");
  add("obs", "場景控制", "OBS 來源設定與預覽", "/studio#obs", "聊天室 彈幕 跑馬燈 麻將排隊框 載入頁");
  add("obs", "場景控制", "串流整合", "/studio#integrations");
  add("game", "戰鬥與活動", "全區戰鬥監視", "/static/combat-monitor.html");
  add("discord", "Discord 工具", "問卦・解卦工作台", "/admin/divination");
  add("operations", "帳號管理", "創作者授權", "/admin/creator-auth");
  add("website", "網站管理", "官網內容與發布紀錄", "https://github.com/OtonashiKoi/OtonashiKoiApp-website");
  add("website", "網站管理", "開啟官網", "https://otonashikoi.github.io/OtonashiKoiApp-website/");

  const { categories, OVERLAYS, loadOverlayValues, buildOverlayUrl } = window.obsSources;
  for (const overlay of OVERLAYS) {
    destinations.push({ project: "obs", category: overlay.category, title: overlay.name,
      url: "/studio?source=" + encodeURIComponent(overlay.id) + "#obs", keywords: overlay.summary, overlay });
  }
  add("obs", "場景控制", "直播轉盤設定與專屬網址", "/studio#interaction");
  const additions = {
    "section-items": "items-btn-new", "section-monsters": "monsters-btn-new",
    "section-weekly-quests": "weekly-add-btn", "section-effect-modules": "effect-modules-btn-new",
    "section-shop": "shop-btn-new"
  };
  let records = [];
  let loaded = false;
  let loadError = "";
  const notice = document.createElement("p");
  notice.className = "hub-notice";
  notice.setAttribute("role", "status");
  work.after(notice);
  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function anchor(title, url, cls) {
    const a = el("a", title, cls);
    if (url.startsWith("/admin#section-") || url.startsWith(location.origin + "/admin#section-")) url = new URL(url, location.origin).hash;
    a.href = url;
    if (!url.startsWith("#")) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
    return a;
  }
  function projects() {
    const map = new Map(builtins.map(([id, name, description, stripe]) => [id, { id, name, description, stripe, tasks: [], links: [] }]));
    for (const record of records) {
      const p = map.get(record._id) || { id: record._id, name: record.name, description: "" };
      p.tasks = record.tasks || [];
      p.links = (record.links || []).filter(l => {
        try {
          const u = new URL(l.url, location.origin);
          return (u.protocol === "https:" || (l.url.startsWith("/") && u.origin === location.origin)) && !u.username && !u.password;
        }
        catch { return false; }
      });
      map.set(p.id, p);
    }
    return map;
  }
  function entries(p) {
    return [...destinations.filter(d => d.project === p.id), ...p.links.map(l => ({...l, project: p.id, custom: true, category: "自訂入口"}))];
  }
  async function api(path = "", method = "GET", body) {
    const r = await fetch("/admin/projects" + path, {
      method, cache: "no-store", headers: { "Content-Type": "application/json", "X-Admin-Projects": "1" },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const error = new Error(data.message || (r.status === 401 ? "登入已失效，請重新登入。" : "專案資料讀取或儲存失敗。"));
      error.status = r.status;
      throw error;
    }
    return data;
  }
  async function refresh() {
    try {
      records = (await api()).projects;
      loaded = true;
      loadError = "";
    } catch (e) { loadError = e.message; }
  }
  function storedUrl(raw) {
    const dest = new URL(raw);
    return dest.origin === location.origin ? dest.pathname + dest.search + dest.hash : dest.href;
  }
  function copyButton(url) {
    const button = el("button", "複製網址");
    button.type = "button";
    button.onclick = async () => {
      const value = typeof url === "function" ? url() : url;
      try { await navigator.clipboard.writeText(value); button.textContent = "已複製"; }
      catch {
        const field = el("input");
        field.readOnly = true;
        field.setAttribute("aria-label", "選取後複製網址");
        field.value = value;
        button.replaceWith(field); field.select();
      }
    };
    return button;
  }
  const groupSubtitles = {
    "玩家與帳務": "查玩家資料、在線狀態與身分階級。",
    "遊戲內容": "編輯道具、怪物、卡片與效果。",
    "任務與劇情": "設定任務條件、查看完成進度，或編寫劇情章節。",
    "戰鬥與活動": "試算傷害、編輯動作，並查看各區戰況。",
    "商店與交易": "管理商品與拍賣，查詢鑽石消耗及抽卡紀錄。",
    "直播金幣活動": "設定投票、抽獎、排隊與轉盤規則。",
    "直播管理": "查看開台狀態、觀眾、斗內與遊戲連動。",
    "名單與商店": "查中獎與排隊名單，開啟直播金幣商城。",
    "聊天室": "選擇留言框外觀，可直接預覽或複製 OBS 網址。",
    "OneComme 本機聊天室": "在開著 OneComme 的直播電腦上使用。",
    "場景控制": "調整來源參數、串流整合與直播轉盤。",
    "魚缸": "預覽觀眾魚群與敵人登場效果。",
    "直播金幣播出畫面": "開啟互動效果、抽獎得主與投票票數畫面。",
    "Discord 工具": "開啟問卦與解卦工作台。",
    "帳號管理": "管理直播平台的創作者授權。",
    "網站管理": "開啟官網或查看網站內容與發布紀錄。",
    "自訂入口": "開啟已保存的連結，或編輯名稱與網址。"
  };
  function projectSubtitle(project) {
    return project.description || (project.links.length ? project.links.slice(0, 3).map(link => link.title).join("、") : "可在入口管理新增這個分類的第一個連結。");
  }
  function collection(title, items, subtitle = groupSubtitles[title] || items.slice(0, 3).map(item => item.title).join("、")) {
    const group = el("section", null, "hub-group");
    const links = el("div", null, "hub-destinations");
    for (const item of items) {
      const section = item.url.startsWith("#section-") ? item.url.slice(1) : "";
      const create = additions[section];
      if (!item.overlay && !item.custom && !create && item.url !== "/static/live-coins/effects.html") {
        links.append(anchor(item.title, item.url, "hub-destination"));
        continue;
      }
      const row = el("article", null, "hub-resource");
      row.append(el("strong", item.title));
      const actions = el("div", null, "hub-actions");
      if (item.overlay) {
        const values = loadOverlayValues(item.overlay);
        const url = () => buildOverlayUrl(item.overlay, loadOverlayValues(item.overlay));
        row.append(el("small", item.overlay.size));
        actions.append(copyButton(url), anchor(item.overlay.local ? "在本機開啟" : "預覽", buildOverlayUrl(item.overlay, values, true)));
        if (item.overlay.fields?.length) actions.append(anchor("設定", item.url));
      } else {
        actions.append(anchor(create ? "管理" : "開啟", item.url));
        if (create) {
          const jump = anchor(byId(create).textContent.replace(/^[＋➕]\s*/, ""), "#" + section + "/new");
          actions.append(jump);
        }
        if (item.project === "obs") actions.append(copyButton(new URL(item.url, location.href).href));
      }
      row.append(actions);
      if (item.custom && loaded) {
        const editor = form("編輯入口", [["入口名稱", "text", 120], ["入口網址", "url", 2048]], async (_id, title, raw) => {
          await api("/" + item.project + "/links/" + item.id, "PATCH", {
            title, url: storedUrl(raw), previous: {title: item.title, url: item.url}
          });
        });
        const [name, url] = editor.querySelectorAll("input");
        name.value = item.title;
        url.value = new URL(item.url, location.href).href;
        editor.querySelector("button").textContent = "儲存修改";
        row.append(editor);
      }
      links.append(row);
    }
    group.append(el("h2", title), el("p", subtitle, "hub-subtitle"), links);
    return group;
  }
  function form(label, fields, save, {fold = true} = {}) {
    const host = el(fold ? "details" : "div", null, "hub-editor");
    if (fold) host.append(el("summary", label));
    const f = el("form");
    const inputs = fields.map(([caption, type, max]) => {
      const input = el("input");
      input.type = type; input.maxLength = max; input.required = true;
      input.setAttribute("aria-label", caption); input.placeholder = caption;
      const label = el("label", caption);
      label.className = "hub-input-label";
      label.append(input);
      f.append(label);
      return input;
    });
    const submit = el("button", label);
    const message = el("span");
    message.setAttribute("role", "status");
    f.append(submit, message);
    host.append(f);
    let requestId, lastValues;
    f.addEventListener("submit", async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const values = inputs.map(i => i.value.trim());
      if (values.some(v => !v)) { message.textContent = "請填寫所有欄位。"; return; }
      if (JSON.stringify(values) !== lastValues) {
        requestId = crypto.randomUUID();
        lastValues = JSON.stringify(values);
      }
      submit.disabled = true;
      try {
        const next = await save(requestId, ...values);
        await refresh();
        if (next && !loadError) location.hash = next;
        else if (loadError) throw new Error(loadError);
        else { render(); byId("hub-title").focus(); }
        notice.textContent = "已儲存。";
      } catch (e) { message.textContent = e.message; }
      finally { submit.disabled = false; }
    });
    return host;
  }
  function tasks(p) {
    const root = el("div", null, "hub-tasks");
    root.append(form("新增待辦", [["待辦事項", "text", 120]], async (id, title) => {
      await api("/" + p.id + "/tasks/" + id, "PUT", {title});
    }, {fold:false}));
    if (!p.tasks.length) root.append(el("p", "目前沒有待辦。"));
    for (const task of p.tasks) {
      const row = el("label", null, "hub-task");
      const select = el("select");
      for (const [value, title] of Object.entries(states)) select.add(new Option(title, value));
      select.value = task.status;
      select.setAttribute("aria-label", task.title + "的進度");
      select.addEventListener("change", async () => {
        select.disabled = true;
        try {
          await api("/" + p.id + "/tasks/" + task.id, "PATCH", {from:task.status, status:select.value});
          task.status = select.value;
          render();
          work.querySelectorAll("select")[p.tasks.indexOf(task)]?.focus();
          notice.textContent = "已更新待辦進度。";
        } catch (e) {
          if (e.status === 409) { await refresh(); render(); }
          select.value = task.status;
          notice.textContent = e.message;
        } finally { select.disabled = false; }
      });
      row.append(el("span", task.title), select);
      root.append(row);
    }
    return root;
  }
  function render() {
    if (!window.adminSessionActive || !byId("section-hub").classList.contains("active")) return;
    const map = projects();
    const [projectKey, tab] = location.hash.slice(1).split("/");
    const p = map.get(projectKey.startsWith("project-") ? projectKey.slice(8) : "game") || map.get("game");
    const query = search.value.trim().toLocaleLowerCase();
    list.replaceChildren(); work.replaceChildren();
    notice.textContent = "";
    byId("hub-title").textContent = query ? "搜尋結果" : p ? p.name : "功能總覽";
    byId("hub-path").textContent = query ? "搜尋" : p ? p.name : "";
    let subtitle = projectSubtitle(p);
    if (query) subtitle = "符合「" + search.value.trim() + "」的管理功能與來源";
    else if (tab === "links") subtitle = "新增管理連結，或修改自訂入口的名稱與網址。";
    else if (tab === "tasks") subtitle = "登記這個分類的待辦事項與完成進度。";
    byId("hub-subtitle").textContent = subtitle;
    const switcher = el("nav", null, "hub-systems");
    switcher.setAttribute("aria-label", "管理分類");
    for (const project of map.values()) {
      const link = anchor(project.name, "#project-" + project.id);
      const description = el("small", projectSubtitle(project));
      description.id = "hub-system-description-" + project.id;
      link.append(description);
      link.setAttribute("aria-label", project.name);
      link.setAttribute("aria-describedby", description.id);
      if (!query && p.id === project.id) link.setAttribute("aria-current", "page");
      switcher.append(link);
    }
    const selector = el("select", null, "hub-system-picker");
    selector.setAttribute("aria-label", "切換管理分類");
    for (const project of map.values()) selector.add(new Option(project.name, project.id));
    selector.value = p.id;
    selector.onchange = () => { location.hash = "#project-" + selector.value; };
    list.append(switcher, selector);
    if (loadError) {
      const retry = el("button", "重新讀取");
      retry.type = "button";
      retry.onclick = async () => { retry.disabled = true; await refresh(); render(); };
      list.append(el("span", loadError + " "), retry);
    }
    if (query) {
      let hits = 0;
      for (const proj of map.values()) {
        const matches = entries(proj).filter(d => [proj.name, d.category, d.title, d.keywords].join(" ").toLocaleLowerCase().includes(query));
        if (matches.length) { list.append(collection(proj.name, matches, projectSubtitle(proj))); hits += matches.length; }
        else if (proj.name.toLocaleLowerCase().includes(query)) { list.append(anchor(proj.name, "#project-" + proj.id, "hub-destination")); hits++; }
      }
      if (!hits) list.append(el("p", "找不到相符的功能或專案。"));
      return;
    }
    const base = "#project-" + p.id;
    const nav = el("nav", null, "hub-tabs");
    nav.setAttribute("aria-label","專案分頁");
    const tools = anchor(p.id === "obs" ? "來源與設定" : "管理功能", base);
    const todo = anchor("專案待辦" + (p.tasks.length ? " · " + p.tasks.length : ""), base + "/tasks");
    (tab === "tasks" ? todo : tools).setAttribute("aria-current","page");
    const settings = anchor("入口管理", base + "/links");
    if (tab === "links") { tools.removeAttribute("aria-current"); settings.setAttribute("aria-current", "page"); }
    nav.append(tools, settings);
    if (tab === "links" || tab === "tasks") nav.append(todo);
    list.append(nav);
    if (tab === "tasks") {
      if (loaded) work.append(tasks(p));
      return;
    }
    const groups = new Map();
    for (const item of entries(p)) {
      if (!groups.has(item.category)) groups.set(item.category, []);
      groups.get(item.category).push(item);
    }
    if (tab !== "links") {
      if (p.id === "obs") {
        for (const name of [...categories, "場景控制", "自訂入口"]) {
          const items = groups.get(name);
          if (!items) continue;
          const group = el("details", null, "hub-obs-group");
          group.open = name === "聊天室";
          group.append(el("summary", name + "（" + items.length + "）"), collection(name, items).lastElementChild);
          list.append(group);
        }
        return;
      }
      for (const [name, items] of groups) list.append(collection(name, items));
      if (p.id === "forwarder") list.append(el("p", "請在轉發主機開啟「啟動設定.command」，即可設定 Threads 來源與 Discord 頻道。"));
      else if (!groups.size) list.append(el("p", "這個專案還沒有功能入口。"));
      return;
    }
    if (loaded) {
      const editor = form("新增功能入口", [["入口名稱", "text", 120], ["入口網址", "url", 2048]], async (id, title, url) => {
        await api("/" + p.id + "/links/" + id, "PUT", {title, url: storedUrl(url)});
      }, {fold:false});
      const picker = el("select");
      picker.setAttribute("aria-label", "選取既有功能");
      picker.add(new Option("自訂網址或選取既有功能", ""));
      for (const dest of destinations) {
        picker.add(new Option(map.get(dest.project).name + "／" + dest.title, dest.url));
      }
      picker.addEventListener("change", () => {
        const dest = destinations.find(d => d.url === picker.value);
        const [title, url] = editor.querySelectorAll("input");
        title.value = dest?.title || "";
        if (dest?.overlay && !dest.overlay.local) url.value = buildOverlayUrl(dest.overlay, loadOverlayValues(dest.overlay));
        else url.value = dest ? new URL(dest.url, location.origin + "/admin").href : "";
      });
      editor.querySelector("form").prepend(picker);
      work.append(editor);
      const custom = entries(p).filter(item => item.custom);
      if (custom.length) work.append(collection("自訂入口", custom));
      work.append(form("新增管理分類", [["分類名稱", "text", 60]], async (id, name) => {
        await api("/" + id, "PUT", {name});
        return "project-" + id + "/links";
      }));
    }
  }
  function navigate() {
    if (!window.adminSessionActive) return;
    const [section, action] = location.hash.slice(1).split("/");
    search.value = "";
    if (sectionButtons.has(section)) {
      if (!byId(section).classList.contains("active")) sectionButtons.get(section).click();
      if (action === "new" && additions[section]) {
        const control = byId(additions[section]);
        control.scrollIntoView({block: "center"});
        control.focus({preventScroll: true});
      }
      const project = projectsForSection[section.slice(8)] || "game";
      const back = byId("hub-back");
      back.href = "#project-" + project;
      back.textContent = "返回" + projects().get(project).name;
    } else {
      window.adminCore.showSection("section-hub");
      render();
      byId("hub-title").focus();
    }
  }
  document.querySelector(".sidebar-nav").addEventListener("click", e => {
    const button = e.target.closest("button[data-target]");
    if (window.adminSessionActive && button && sectionButtons.has(button.dataset.target) && location.hash.split("/")[0] !== "#" + button.dataset.target) {
      location.hash = button.dataset.target;
    }
  }, true);
  byId("section-hub").addEventListener("click", event => {
    const a = event.target.closest("a");
    if (a && a.getAttribute("href") === (location.hash || "#home") && search.value) {
      search.value = ""; render();
    }
  });
  search.addEventListener("input",render);
  window.addEventListener("hashchange",navigate);
  document.addEventListener("adminSessionReady", async () => {
    document.body.classList.add("admin-authed");
    for (const group of document.querySelectorAll(".nav-group")) {
      group.classList.remove("is-open");
      group.querySelector(".nav-group-toggle").setAttribute("aria-expanded", "false");
    }
    navigate();
    await refresh();
    render();
  });
})();
