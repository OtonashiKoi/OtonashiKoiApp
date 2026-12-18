(() => {
  "use strict";
  const el = key => document.getElementById("summon-history-" + key);
  const time = new Intl.DateTimeFormat("zh-TW", {timeZone:"Asia/Taipei", dateStyle:"short", timeStyle:"medium", hour12:false});
  const pools = {companions:"夥伴池",pets:"寵物池",starter:"新手卡包"};
  const currencies = {gold:"金幣",diamond:"鑽石"};
  let sequence = 0, current, filters;
  function showEntries(entries) {
    const host = el("list");
    host.replaceChildren();
    if (!entries.length) return;
    const table = document.createElement("table");
    table.className = "shop-table";
    const head = table.createTHead().insertRow();
    for (const text of ["時間（台灣）","玩家","卡池","實付","抽卡結果"]) {
      const cell = document.createElement("th");
      cell.scope = "col"; cell.textContent = text; head.append(cell);
    }
    const body = table.createTBody();
    for (const e of entries) {
      const row = body.insertRow();
      const currency = currencies[e.currency] || e.currency;
      const paid = e.ticketId ? (e.ticketName || e.ticketId) + " ×1" : e.cost == null ? "未記載" : e.cost.toLocaleString("zh-TW") + " " + currency;
      for (const text of [time.format(new Date(e.completedAt)),e.playerName,currency + "・" + (pools[e.pool] || e.pool),paid])
        row.insertCell().textContent = text;
      const detail = document.createElement("details"), summary = document.createElement("summary");
      summary.textContent = e.prizes.length + " 抽";
      detail.append(summary);
      const list = document.createElement("ol");
      for (const prize of e.prizes) {
        const item = document.createElement("li");
        item.textContent = [prize.name,prize.stars && (prize.stars + "★"), prize.tier || prize.petRarity,
          prize.shards && ("碎片 ×" + prize.shards)].filter(Boolean).join(" · ");
        list.append(item);
      }
      detail.append(list); row.insertCell().append(detail);
    }
    host.append(table);
  }
  async function load(page = 1, asOf) {
    const run = ++sequence;
    if (page === 1 && !asOf) filters = {period:el("period").value,player:el("player").value.trim()};
    const params = new URLSearchParams({...filters,page:String(page)});
    if (asOf) params.set("asOf",asOf);
    el("status").textContent = "正在查詢抽卡紀錄…";
    el("pages").hidden = true; el("list").replaceChildren();
    try {
      const data = await window.adminCore.request("/admin/console/summon-history?" + params);
      if (run !== sequence) return;
      current = data; showEntries(data.entries);
      const pages = Math.max(1,Math.ceil(data.orders/data.pageSize));
      el("status").textContent = "截至 " + time.format(new Date(data.asOf)) + "（台灣），共 " + data.orders + " 筆，" + data.draws + " 抽。";
      el("pages").hidden = pages === 1; el("page").textContent = page + " / " + pages;
      el("prev").disabled = page <= 1; el("next").disabled = page >= pages;
    } catch (error) { if (run === sequence) el("status").textContent = "無法載入：" + error.message; }
  }
  el("form").addEventListener("submit",e=>{e.preventDefault();load();});
  el("period").addEventListener("change",()=>load());
  el("prev").addEventListener("click",()=>load(current.page-1,current.asOf));
  el("next").addEventListener("click",()=>load(current.page+1,current.asOf));
  document.querySelector('[data-target="section-summon-history"]').addEventListener("click",()=>load());
  document.addEventListener("adminConnected",()=>{
    if (document.getElementById("section-summon-history").classList.contains("active")) load();
  });
})();
