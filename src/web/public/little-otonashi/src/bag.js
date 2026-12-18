const bagGroups = {
  all: "全部收藏",
  equipment: "裝備",
  card: "怪物卡",
  gem: "寶石",
  consumable: "消耗品",
  ...(FieldLoot.petsOpen ? {pet:"寵物"} : {}),
  produce: "怪物素材",
  metal: "貴金屬",
  collection: "收藏品",
};
const bagPrefsKey = "little-otonashi-bag-filters-v1";
const defaultBagFilters = () => ({
  group: "all",
  slot: "all",
  family: "all",
  name: "",
  sort: "default",
  tiers: [],
  elements: [],
  enchants: [],
});
let bagFilters = defaultBagFilters();
try {
  const f = JSON.parse(localStorage.getItem(bagPrefsKey));
  if (
    f &&
    Object.hasOwn(bagGroups, f.group) &&
    [f.tiers, f.elements, f.enchants].every(Array.isArray)
  )
    Object.assign(bagFilters, f);
} catch {}
function itemGroup(id, i) {
  if (i.type==="monster_material")return "produce";
  if (i.type==="precious_metal")return "metal";
  if (i.cardOf) return "card";
  if (["equipment", "job_badge", "title"].includes(i.type)) return "equipment";
  if (i.type === "pet_egg" || i.type === "pet") return "pet";
  if (
    Object.values(rules.ENHANCE_GEMS).includes(id) ||
    id.startsWith("element-stone-")
  )
    return "gem";
  return ["collectible", "collection"].includes(i.type)
    ? "collection"
    : "consumable";
}
function bagControls({ body, add, btn }, state, render, openDismantle) {
  const f = state.filters || bagFilters;
  function change(patch, focus) {
    Object.assign(f, patch);
    try {
      if (!state.filters) localStorage.setItem(bagPrefsKey, JSON.stringify(f));
    } catch {}
    render();
    if (focus) {
      const el = body.querySelector('[aria-label="' + focus + '"]');
      el?.focus({ preventScroll: true });
      if (el?.type === "search")
        el.setSelectionRange(el.value.length, el.value.length);
    }
  }
  function select(parent, label, options, key) {
    const el = add("select", "", parent);
    el.setAttribute("aria-label", label);
    for (const [v, text] of Object.entries(options)) {
      const o = add("option", text, el);
      o.value = v;
    }
    el.value = f[key];
    el.onchange = () => change({ [key]: el.value }, label);
  }
  const nav = state.filters ? null : add("div", "", body, "bag-tabs");
  for (const [key, label] of Object.entries(nav ? bagGroups : {})) {
    const b = btn(
      label,
      () =>
        change({
          group: key,
          slot: "all",
          family: "all",
          tiers: [],
          elements: [],
          enchants: [],
        }),
      nav,
    );
    const art={all:"assets/world/hud-bag.webp",equipment:"assets/world/hud-gear.webp",card:catalog.items[catalog.monsters[22].drops[0][0]]?.icon,
      produce:catalog.items["produce-0-0"]?.icon,metal:catalog.items["ore-gold"]?.icon,gem:catalog.items[serviceData.gifts[0].itemId]?.icon,consumable:"assets/items/121.webp",pet:"assets/items/17.webp",collection:"assets/world/hud-map.webp"};
    if(art[key])illustrateControl(b,art[key],true);
    b.setAttribute("aria-pressed", String(f.group === key));
  }
  const bar = add("div", "", body, "bag-search");
  const input = add("input", "", bar);
  input.type = "search";
  input.placeholder = "搜尋名稱";
  input.setAttribute("aria-label", "搜尋背包道具");
  input.value = f.name;
  input.oninput = (e) => {
    if (!e.isComposing) change({ name: input.value }, "搜尋背包道具");
  };
  input.oncompositionend = () => change({ name: input.value }, "搜尋背包道具");
  select(
    bar,
    "排序",
    {
      default: "預設排序",
      tier_desc: "階級高到低",
      tier_asc: "階級低到高",
      name: "名稱",
      enhance: "強化高到低",
    },
    "sort",
  );
  const b = btn(
    "篩選",
    () => {
      state.open = !state.open;
      render();
    },
    bar,
  );
  b.setAttribute("aria-expanded", String(!!state.open));
  if (openDismantle) btn("分解", openDismantle, bar, "dismantle-entry");
  let options, optionKey;
  function refreshOptions(base) {
    if (!state.open) return;
    const key = JSON.stringify([...new Set(base.flatMap(([id]) => {
      const item = catalog.items[id];
      return [item.tier, ...(item.enchantments || []).map(e => [e.key, e.label].join("/"))];
    }))].sort());
    if (key === optionKey) return;
    optionKey = key;
    options?.remove();
    const box = options = add("div", "", body, "filter-box");
    bar.after(box);
    if (["all", "equipment"].includes(f.group)) {
      select(
        box,
        "部位",
        {
          all: "全部部位",
          weapon: "武器",
          shield: "盾牌",
          head_top: "頭上",
          head_mid: "頭中",
          head_low: "頭下",
          armor: "上衣",
          garment: "披風",
          shoes: "鞋子",
          accessory: "飾品",
          job_eq: "職業徽章",
          title_eq: "稱號",
        },
        "slot",
      );
      if (f.slot === "weapon")
        select(
          box,
          "武器類型",
          {
            all: "全部武器",
            melee1: "單手近戰",
            melee2: "雙手近戰",
            bow: "遠程",
            magic: "魔法／骰子",
          },
          "family",
        );
    }
    const choose = (key, title, entries) => {
      if (!entries.length) return;
      const row = add("div", "", box, "filter-picks");
      add("b", title, row);
      for (const [value, label] of entries) {
        const on = f[key].includes(value),
          b = btn(
            label,
            () =>
              change({
                [key]: on
                  ? f[key].filter((k) => k !== value)
                  : [...f[key], value],
              }),
            row,
          );
        b.setAttribute("aria-pressed", String(on));
      }
    };
    choose(
      "tiers",
      "階級",
      ["SS", "S", "A", "B", "C", "D"]
        .filter(
          (t) =>
            base.some(([id]) => catalog.items[id].tier === t) ||
            f.tiers.includes(t),
        )
        .map((t) => [t, t]),
    );
    if (["all", "equipment"].includes(f.group)) {
      choose("elements", "元素", Object.entries(rules.ELEMENT_LABELS));
      const avail = new Map(
        base.flatMap(([id]) =>
          (catalog.items[id].enchantments || []).map((e) => [e.key, e.label]),
        ),
      );
      for (const en of f.enchants) avail.set(en.key, en.label);
      if (avail.size) {
        const row = add("div", "", box, "filter-picks");
        add("b", "附魔", row);
        for (const [key, label] of avail) {
          const on = f.enchants.some((e) => e.key === key),
            eb = btn(
              label,
              () =>
                change({
                  enchants: on
                    ? f.enchants.filter((e) => e.key !== key)
                    : [...f.enchants, { key, label, min: 0 }],
                }),
              row,
            );
          eb.disabled = !on && f.enchants.length === 3;
          eb.setAttribute("aria-pressed", String(on));
        }
        for (const en of f.enchants) {
          const lbl = add("label", en.label + " ≥ ", box),
            n = add("input", "", lbl);
          n.type = "number";
          n.min = "0";
          n.step = "0.1";
          n.value = en.min;
          n.onchange = () =>
            change({
              enchants: f.enchants.map((e) =>
                e.key === en.key
                  ? { ...e, min: Math.max(0, Number(n.value) || 0) }
                  : e,
              ),
            });
        }
      }
    }
    btn("清除篩選", () => change(state.filters ? {...defaultBagFilters(), group: "equipment"} : defaultBagFilters()), box);
  }
  const empty = add("small", "沒有符合條件的道具", body);
  return () => {
    const owned = Object.entries(hero.bag).filter(
      ([id, n]) => n > 0 && catalog.items[id] && (catalog.items[id].type!=="job_badge" || gmJobSwap()) && !FieldLoot.suspendedPet(catalog.items[id]),
    );
    const base = (state.filters ? owned.filter(([id]) => dismantleYield(id)) : owned).filter(
      ([id]) => f.group === "all" || itemGroup(id, catalog.items[id]) === f.group,
    );
    refreshOptions(base);
    const entries = filteredBagEntries(base, f);
    empty.hidden = entries.length > 0;
    return entries;
  };
}
function filteredBagEntries(base, f) {
  const rank = (t) => ({ SS: 6, S: 5, A: 4, B: 3, C: 2, D: 1 })[t] || 0;
  return base
    .filter(([id]) => {
      const i = catalog.items[id],
        el = rules.resolveElementsMap(i);
      if (
        !i.name
          .toLocaleLowerCase()
          .includes(f.name.trim().toLocaleLowerCase()) ||
        (f.tiers.length && !f.tiers.includes(i.tier))
      )
        return false;
      if (
        f.slot !== "all" &&
        (f.slot === "accessory"
          ? !i.slot?.startsWith("accessory")
          : i.slot !== f.slot)
      )
        return false;
      if (f.slot === "shield" && FieldLoot.retiredWeapon(id,i)) return false;
      if (f.slot === "weapon" && f.family !== "all") {
        const family =
          i.weapon === "bow"
            ? "bow"
            : i.weapon === "dice" || i.weapon?.startsWith("staff")
              ? "magic"
              : i.hand2
                ? "melee2"
                : "melee1";
        if (f.family !== family) return false;
      }
      return (
        f.elements.every((k) => el[k] > 0) &&
        f.enchants.every((e) =>
          (i.enchantments || []).some(
            (a) => a.key === e.key && a.value >= e.min,
          ),
        )
      );
    })
    .sort(([a], [b]) => {
      const x = catalog.items[a],
        y = catalog.items[b],
        td = rank(y.tier) - rank(x.tier),
        name = x.name.localeCompare(y.name, "zh-Hant");
      if (f.sort === "name") return name;
      if (f.sort === "enhance")
        return (y.enhance || 0) - (x.enhance || 0) || td || name;
      if (f.sort === "tier_asc")
        return (rank(x.tier) || 99) - (rank(y.tier) || 99) || name;
      if (f.sort === "default") {
        const order = Object.keys(bagGroups);
        const diff =
          order.indexOf(itemGroup(a, x)) - order.indexOf(itemGroup(b, y));
        if (diff) return diff;
      }
      return td || name || (y.enhance || 0) - (x.enhance || 0);
    });
}
