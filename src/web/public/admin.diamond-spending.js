(() => {
  "use strict";
  const el = name => document.getElementById("diamond-" + name);
  const number = new Intl.NumberFormat("zh-TW");
  const time = new Intl.DateTimeFormat("zh-TW", {timeZone:"Asia/Taipei", hour12:false,
    year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"});
  const names = new Map(Object.entries({
    "shop:purchase":"遊戲商店", "summon:purchase":"星願召喚", "pass:unlock":"進階通行證",
    "backpack:expand":"背包擴充", "merch:purchase":"周邊商城", "auction:purchase":"拍賣買入",
    "admin:manual-deduct":"管理員扣款", unknown:"未標示用途"
  }));
  let current, serial = 0;

  function table(container, headers, rows, emptyText = "這段期間沒有扣款。") {
    container.replaceChildren();
    if (!rows.length) { container.textContent = emptyText; return; }
    const grid = document.createElement("table");
    grid.className = "shop-table";
    const head = grid.createTHead().insertRow();
    for (const label of headers) {
      const cell = document.createElement("th");
      cell.scope = "col"; cell.textContent = label; head.append(cell);
    }
    const body = grid.createTBody();
    for (const values of rows) {
      const row = body.insertRow();
      for (const value of values) row.insertCell().textContent = value;
    }
    container.append(grid);
  }
  async function load(page = 1, asOf) {
    const sequence = ++serial;
    const query = new URLSearchParams({ period:el("period").value, page:String(page) });
    if (asOf) query.set("asOf",asOf);
    el("status").textContent = "正在查詢扣款…";
    el("results").hidden = true;
    try {
      const data = await window.adminCore.request("/admin/console/diamond-spending?" + query);
      if (sequence !== serial) return;
      current = data;
      const fmt = n => number.format(n);
      el("total").textContent = "玩家消費　" + fmt(data.totals.player) + " 鑽";
      el("other").textContent = "另外列計：拍賣買入 " + fmt(data.totals.auction) + " 鑽，管理扣款 " + fmt(data.totals.admin) + " 鑽。";
      table(el("sources"),["用途","扣款（鑽）","筆數"],data.sources.map(s=>[names.get(s.source) || s.source,fmt(s.amount),fmt(s.count)]));
      table(el("entries"),["時間（台灣）","玩家","用途","扣款（鑽）"],data.entries.map(e=>[
        time.format(new Date(e.createdAt)), e.name || e.playerId || "未知玩家", names.get(e.source) || e.source, fmt(e.amount)]));
      const pages = Math.max(1,Math.ceil(data.count / data.pageSize));
      el("pages").hidden = pages === 1;
      el("prev").disabled = page === 1;
      el("next").disabled = page >= pages;
      el("page").textContent = page + " / " + pages;
      el("status").textContent = "截至 " + time.format(new Date(data.asOf)) + "（台灣），共 " + fmt(data.count) + " 筆扣款。";
      el("results").hidden = false;
    } catch (error) {
      if (sequence === serial) el("status").textContent = "無法載入：" + error.message;
    }
  }
  el("refresh").addEventListener("click",()=>load());
  el("period").addEventListener("change",()=>load());
  el("prev").addEventListener("click",()=>load(current.page-1,current.asOf));
  el("next").addEventListener("click",()=>load(current.page+1,current.asOf));
  let holdings, holdingsPage = 1, holdingsRequest = 0;
  const rowsPerPage = 10;
  function showHoldings() {
    if (!holdings) return;
    const term = el("holdings-search").value.trim().toLowerCase();
    const rows = holdings.entries.filter(entry => entry.name.toLowerCase().includes(term) || entry.playerId.includes(term));
    const pages = Math.max(1, Math.ceil(rows.length / rowsPerPage));
    holdingsPage = Math.min(pages, Math.max(1, holdingsPage));
    const offset = (holdingsPage - 1) * rowsPerPage;
    table(el("holdings-list"), ["持有人", "持有鑽石", "玩家 ID"],
      rows.slice(offset, offset + rowsPerPage).map(entry => [entry.name, number.format(entry.diamond), entry.playerId]),
      term ? "找不到符合的持有人。" : "目前沒有持有鑽石的玩家。");
    el("holdings-prev").disabled = holdingsPage === 1;
    el("holdings-next").disabled = holdingsPage === pages;
    el("holdings-page").textContent = holdingsPage + " / " + pages + " 頁";
  }
  async function loadHoldings() {
    const sequence = ++holdingsRequest;
    el("holdings-total").textContent = "流通鑽石總數";
    el("holdings-results").hidden = true;
    el("holdings-status").textContent = "正在查詢錢包…";
    try {
      const data = await window.adminCore.request("/admin/console/diamond-holdings");
      if (sequence !== holdingsRequest) return;
      holdings = data;
      holdingsPage = 1;
      el("holdings-total").textContent = "流通鑽石 " + number.format(data.total) + " 鑽 · " + number.format(data.entries.length) + " 位持有人";
      el("holdings-status").textContent = "已排除音無恋。更新於 " + time.format(new Date(data.asOf)) + "（台灣）";
      showHoldings();
      el("holdings-results").hidden = false;
    } catch (error) {
      if (sequence === holdingsRequest) el("holdings-status").textContent = "無法載入：" + error.message;
    }
  }
  el("holdings-refresh").addEventListener("click", loadHoldings);
  el("holdings-search").addEventListener("input", () => { holdingsPage = 1; showHoldings(); });
  el("holdings-prev").addEventListener("click", () => { holdingsPage--; showHoldings(); });
  el("holdings-next").addEventListener("click", () => { holdingsPage++; showHoldings(); });

  const tabs = ["spending", "holdings"];
  let active = new URLSearchParams(location.search).get("view") === "holdings" ? "holdings" : "spending";
  function openTab(tab) {
    active = tab;
    for (const name of tabs) {
      const selected = name === tab;
      const button = el(name + "-tab");
      button.classList.toggle("active", selected);
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
      el(name + "-panel").hidden = !selected;
    }
    if (tab === "holdings") loadHoldings();
    else load();
  }
  for (const name of tabs) {
    const button = el(name + "-tab");
    button.addEventListener("click", () => openTab(name));
    button.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? "spending" : event.key === "End" ? "holdings" : tabs.find(tab => tab !== name);
      el(next + "-tab").focus();
      openTab(next);
    });
  }
  document.querySelector('[data-target="section-diamond-spending"]').addEventListener("click", () => openTab(active));
  document.addEventListener("adminConnected", () => {
    if (document.getElementById("section-diamond-spending").classList.contains("active")) openTab(active);
  });
})();
