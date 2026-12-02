"use strict";

// ===================================================================
// 1. Species with a released Great One (checked 2 Dec 2026).
//    Scimitar-Horned Oryx is due 9 Dec 2026: add it here then.
// ===================================================================
const SPECIES = [
  "Black Bear",
  "Fallow Deer",
  "Jaguar",
  "Moose",
  "Mule Deer",
  "Red Deer",
  "Red Fox",
  "Ring-necked Pheasant",
  "Roe Deer",
  "Tahr",
  "Taruca",
  "Whitetail Deer",
  "Wild Boar",
];

// Every logged animal is an "event". Its type is one of these letters.
const LABELS = { k: "Kill", d: "Diamond", r: "Rare", s: "Super Rare", g: "Great One" };
const DOT_CLASS = { k: "kill", d: "diamond", r: "rare", s: "super", g: "go" };
// Which setting switches each tag button on/off.
const TAG_SETTING = { d: "diamond", r: "rare", s: "superRare" };

const SAVE_KEY = "greatOneTracker";

// ===================================================================
// 2. Saving and loading
// ===================================================================
// state.log looks like: { "Red Deer": [ { t: "k", at: 1733100000000 }, { t: "r", f: "Albino", at: ... } ] }
function freshState() {
  return {
    v: 2,
    species: SPECIES[0],
    show: { diamond: true, rare: true, superRare: true, fur: true, awake: true },
    seenIntro: false,
    log: {},
  };
}

// Turns any saved data (old version 1, or a backup file) into the current format.
function migrate(raw) {
  const s = freshState();
  if (!raw || typeof raw !== "object") return s;

  if (raw.v === 2 && raw.log && typeof raw.log === "object") {
    if (SPECIES.includes(raw.species)) s.species = raw.species;
    s.seenIntro = raw.seenIntro === true;
    if (raw.show && typeof raw.show === "object") {
      for (const key of Object.keys(s.show)) {
        if (typeof raw.show[key] === "boolean") s.show[key] = raw.show[key];
      }
    }
    for (const [sp, list] of Object.entries(raw.log)) {
      if (!Array.isArray(list)) continue;
      s.log[sp] = list
        .filter((e) => e && LABELS[e.t])
        .map((e) => {
          const clean = { t: e.t, at: Number(e.at) || 0 };
          if (typeof e.f === "string" && e.f.trim()) clean.f = e.f.trim().slice(0, 40);
          if (Number(e.x) > 0) clean.x = Math.floor(Number(e.x));
          return clean;
        });
    }
    return s;
  }

  // Version 1: { selected, counts: { "Red Deer": 12 }, greatOnes: [ { species, kills, date } ] }
  if (raw.counts || raw.greatOnes) {
    if (SPECIES.includes(raw.selected)) s.species = raw.selected;
    for (const g of raw.greatOnes || []) {
      if (!g || !g.species) continue;
      const kills = Math.max(0, Math.floor(Number(g.kills) || 0));
      // x = kills that happened before this Great One but weren't logged one by one
      (s.log[g.species] ||= []).push({ t: "g", x: kills, at: Date.parse(g.date) || 0 });
    }
    for (const [sp, count] of Object.entries(raw.counts || {})) {
      const n = Math.max(0, Math.floor(Number(count) || 0));
      const list = (s.log[sp] ||= []);
      for (let i = 0; i < n; i++) list.push({ t: "k", at: 0 });
    }
  }
  return s;
}

function loadState() {
  try {
    const text = localStorage.getItem(SAVE_KEY);
    if (text) return migrate(JSON.parse(text));
  } catch (error) {
    // Storage blocked or data broken: start fresh.
  }
  return freshState();
}

function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (error) {
    toast("Couldn't save. Is private browsing on?");
  }
}

let state = loadState();

// ===================================================================
// 3. Small helpers
// ===================================================================
const $ = (id) => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function eventsFor(species) {
  return state.log[species] || [];
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function odds(kills, hits) {
  return hits ? `1 in ${Math.max(1, Math.round(kills / hits))}` : "–";
}

function formatDate(at) {
  if (!at) return "Before tracking";
  return new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function timeAgo(at) {
  if (!at) return "Earlier";
  const secs = (Date.now() - at) / 1000;
  if (secs < 60) return "Just now";
  if (secs < 3600) return `${Math.floor(secs / 60)} min ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)} h ago`;
  return formatDate(at);
}

// Works out every number for one species in a single pass through its events.
function computeStats(species) {
  const list = eventsFor(species);
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);

  const s = {
    kills: 0, diamonds: 0, rares: 0, supers: 0, gos: 0, today: 0,
    furs: {}, goList: [],
    grind: { kills: 0, diamonds: 0, rares: 0, supers: 0 },
  };

  for (const e of list) {
    const extra = e.x || 0;
    s.kills += 1 + extra;
    if (e.at >= dayStart.getTime()) s.today += 1;
    const isDiamond = e.t === "d" || e.t === "s";
    const isRare = e.t === "r" || e.t === "s";
    if (isDiamond) s.diamonds += 1;
    if (isRare) s.rares += 1;
    if (e.t === "s") s.supers += 1;
    if (e.f && e.t !== "g") s.furs[e.f] = (s.furs[e.f] || 0) + 1;

    if (e.t === "g") {
      s.gos += 1;
      // The Great One itself is the last kill of the grind.
      s.goList.push({ kill: s.grind.kills + 1 + extra, at: e.at, f: e.f });
      s.grind = { kills: 0, diamonds: 0, rares: 0, supers: 0 };
    } else {
      s.grind.kills += 1;
      if (isDiamond) s.grind.diamonds += 1;
      if (isRare) s.grind.rares += 1;
      if (e.t === "s") s.grind.supers += 1;
    }
  }
  return s;
}

// Fur names used before for this species, most used first.
function knownFurs(species) {
  const counts = {};
  for (const e of eventsFor(species)) {
    if (e.f) counts[e.f] = (counts[e.f] || 0) + 1;
  }
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
}

// ===================================================================
// 4. Adding and removing events
// ===================================================================
function addEvent(type, fur) {
  const species = state.species;
  const event = { t: type, at: Date.now() };
  if (fur) event.f = fur;
  (state.log[species] ||= []).push(event);
  save();
  render();
  bumpCounter();

  const grind = computeStats(species).grind.kills;
  let msg;
  if (type === "g") {
    msg = `★ Great One ${species} logged!`;
    celebrate(species, computeStats(species).goList.at(-1).kill);
  } else {
    msg = `${LABELS[type]}${fur ? ` (${fur})` : ""} · kill ${grind}`;
    if (grind % 50 === 0) msg = `${grind} kills this grind! Keep going`;
  }
  toast(msg, () => removeEvent(species, event, true));
  keepAwake();
}

// Big gold screen when a Great One is logged. Tap anywhere to close.
let celebrateTimer;
function celebrate(species, kill) {
  $("celebrateText").textContent = `${species} on kill ${kill}`;
  const box = $("celebrate");
  box.hidden = false;
  clearTimeout(celebrateTimer);
  celebrateTimer = setTimeout(() => { box.hidden = true; }, 4000);
}
$("celebrate").addEventListener("click", () => {
  $("celebrate").hidden = true;
});

// ===== Keep the screen on (Wake Lock) =====
// Stops the phone auto-locking while it sits next to you during a hunt.
let wakeLock = null;
const canWake = "wakeLock" in navigator;
async function keepAwake() {
  if (!canWake) return;
  const want = state.show.awake && document.visibilityState === "visible";
  if (want && !wakeLock) {
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; });
    } catch (error) {
      wakeLock = null; // e.g. low battery mode said no
    }
  } else if (!want && wakeLock) {
    wakeLock.release();
    wakeLock = null;
  }
}
document.addEventListener("visibilitychange", keepAwake);

function removeEvent(species, event, quiet) {
  const list = eventsFor(species);
  const index = list.indexOf(event);
  if (index < 0) return;
  list.splice(index, 1);
  save();
  render();
  if (quiet) {
    toast("Undone");
  } else {
    toast(`Removed ${LABELS[event.t]}`, () => {
      list.splice(Math.min(index, list.length), 0, event);
      save();
      render();
      toast("Restored");
    });
  }
}

function bumpCounter() {
  const node = $("grindCount");
  node.classList.remove("bump");
  void node.offsetWidth; // restart the animation
  node.classList.add("bump");
}

// ===================================================================
// 5. Pop-up sheet and toast
// ===================================================================
function openSheet({ title, text, content, actions }) {
  $("sheetTitle").textContent = title;
  $("sheetText").textContent = text || "";
  $("sheetContent").replaceChildren(...(content ? [content] : []));
  $("sheetActions").replaceChildren(
    ...actions.map((action) => {
      const button = el("button", `btn ${action.style || "secondary"}`, action.label);
      button.addEventListener("click", () => {
        closeSheet();
        if (action.onClick) action.onClick();
      });
      return button;
    })
  );
  const sheet = $("sheet");
  clearTimeout(sheetTimer); // cancel a close that's still finishing
  sheet.hidden = false;
  void sheet.offsetWidth; // let the browser see it before sliding it in
  sheet.classList.add("open");
}

let sheetTimer;
function closeSheet() {
  const sheet = $("sheet");
  sheet.classList.remove("open");
  clearTimeout(sheetTimer);
  sheetTimer = setTimeout(() => { sheet.hidden = true; }, 220);
}

$("sheet").addEventListener("click", (e) => {
  if (e.target.hasAttribute("data-close")) closeSheet();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeSheet();
});

let toastTimer;
function toast(message, undo) {
  $("toastMsg").textContent = message;
  const undoButton = $("toastUndo");
  undoButton.hidden = !undo;
  undoButton.onclick = undo ? () => { hideToast(); undo(); } : null;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 4000);
}
function hideToast() {
  $("toast").classList.remove("show");
}

// A text box plus quick-pick buttons for fur names.
function furPicker(species) {
  const wrap = el("div");
  const input = el("input");
  input.type = "text";
  input.placeholder = "Fur name, e.g. Albino (optional)";
  input.maxLength = 40;
  input.autocomplete = "off";
  input.setAttribute("autocapitalize", "words");
  wrap.append(input);

  const furs = knownFurs(species).slice(0, 10);
  if (furs.length) {
    const chips = el("div", "fur-chips");
    for (const fur of furs) {
      const chip = el("button", "", fur);
      chip.type = "button";
      chip.addEventListener("click", () => {
        input.value = fur;
        chips.querySelectorAll("button").forEach((b) => b.classList.toggle("picked", b === chip));
      });
      chips.append(chip);
    }
    wrap.append(chips);
  }
  return { node: wrap, value: () => input.value.trim().replace(/\s+/g, " ") };
}

// ===================================================================
// 6. Drawing the screens
// ===================================================================
function render() {
  $("species").value = state.species;
  renderHunt();
  renderStats();
  renderSettings();
}

function renderHunt() {
  const s = computeStats(state.species);
  const show = state.show;

  $("grindCount").textContent = s.grind.kills;
  $("qsKills").textContent = s.kills;
  $("qsGOs").textContent = s.gos;
  $("qsGOs").classList.toggle("gold-num", s.gos > 0);
  $("qsToday").textContent = s.today;

  // First-visit tips: only when nothing has been logged anywhere yet.
  const anything = Object.values(state.log).some((list) => list.length > 0);
  $("welcome").hidden = state.seenIntro || anything;

  // Show each species' current grind in the picker, e.g. "Red Deer · 37".
  for (const option of $("species").options) {
    const g = computeStats(option.value).grind.kills;
    option.textContent = g ? `${option.value} · ${g}` : option.value;
  }

  const chips = [];
  if (show.diamond) chips.push(["diamond", "Diamonds", s.grind.diamonds]);
  if (show.rare) chips.push(["rare", "Rares", s.grind.rares]);
  if (show.superRare) chips.push(["super", "Super Rares", s.grind.supers]);
  $("grindChips").replaceChildren(
    ...chips.map(([cls, label, n]) => {
      const chip = el("div", `chip ${cls}`);
      chip.append(el("b", "", n), el("span", "", label));
      return chip;
    })
  );
  $("grindChips").style.gridTemplateColumns = `repeat(${chips.length || 1}, 1fr)`;

  let anyTag = false;
  document.querySelectorAll(".btn-tag").forEach((button) => {
    const on = show[TAG_SETTING[button.dataset.type]];
    button.hidden = !on;
    if (on) anyTag = true;
  });
  $("tagRow").hidden = !anyTag;
  $("tagHint").hidden = !anyTag;

  // Recent activity: newest first, last 8. Each shows its kill number in the grind.
  const list = eventsFor(state.species);
  const killNo = new Map();
  let n = 0;
  for (const e of list) {
    n += 1 + (e.t === "g" ? e.x || 0 : 0);
    killNo.set(e, n);
    if (e.t === "g") n = 0;
  }
  const recent = list.slice(-8).reverse();
  $("recent").replaceChildren(
    ...recent.map((event) => {
      const li = el("li");
      const main = el("div", "event-main");
      const label = event.t === "g" ? `★ Great One on kill ${killNo.get(event)}` : `${LABELS[event.t]} #${killNo.get(event)}`;
      const title = el("div", "event-title", label);
      if (event.f) title.append(el("span", "event-fur", ` · ${event.f}`));
      main.append(title, el("div", "event-time", timeAgo(event.at)));
      const remove = el("button", "remove", "×");
      remove.setAttribute("aria-label", `Remove ${LABELS[event.t]}`);
      remove.addEventListener("click", () => removeEvent(state.species, event));
      li.append(el("span", `dot ${DOT_CLASS[event.t]}`), main, remove);
      return li;
    })
  );
  $("recentEmpty").hidden = list.length > 0;
  $("btnUndo").disabled = list.length === 0;
}

function statTile(value, label) {
  const tile = el("div", "stat");
  tile.append(el("b", "", value), el("span", "", label));
  return tile;
}

function row(left, right, sub, dotClass) {
  const r = el("div", "row");
  if (dotClass) r.append(el("span", `dot ${dotClass}`));
  const grow = el("div", "grow", left);
  if (sub) grow.append(sub);
  r.append(grow, el("span", "num", right));
  return r;
}

// 4 tiles look best as 2×2; otherwise up to 3 per row.
function balanceGrid(grid) {
  const n = grid.childElementCount;
  grid.style.gridTemplateColumns = `repeat(${n === 4 ? 2 : Math.min(n, 3)}, 1fr)`;
  return grid;
}

function card(title, ...children) {
  const c = el("div", "card");
  c.append(el("h2", "card-title", title), ...children);
  return c;
}

function renderStats() {
  const species = state.species;
  const s = computeStats(species);
  const show = state.show;
  const box = $("statsSpecies");

  if (s.kills === 0) {
    box.replaceChildren(card(species, el("p", "empty", "No kills logged for this species yet.")));
  } else {
    const parts = [];

    // Current grind
    const grind = el("div", "stat-grid");
    grind.append(statTile(s.grind.kills, "Kills"));
    if (show.diamond) grind.append(statTile(s.grind.diamonds, "Diamonds"));
    if (show.rare) grind.append(statTile(s.grind.rares, "Rares"));
    if (show.superRare) grind.append(statTile(s.grind.supers, "Super Rares"));
    parts.push(card(`${species}: current grind`, balanceGrid(grind)));

    // All time
    const all = el("div", "stat-grid");
    all.append(statTile(s.kills, "Kills"), statTile(s.gos, "Great Ones"), statTile(s.today, "Today"));
    if (show.diamond) all.append(statTile(s.diamonds, "Diamonds"));
    if (show.rare) all.append(statTile(s.rares, "Rares"));
    if (show.superRare) all.append(statTile(s.supers, "Super Rares"));
    parts.push(card("All time", balanceGrid(all)));

    // Your luck (odds)
    const luck = el("div");
    if (show.diamond) luck.append(row("Diamond", odds(s.kills, s.diamonds), null, "diamond"));
    if (show.rare) luck.append(row("Rare", odds(s.kills, s.rares), null, "rare"));
    if (show.superRare) luck.append(row("Super Rare", odds(s.kills, s.supers), null, "super"));
    if (s.gos) {
      const avg = Math.round(s.goList.reduce((sum, g) => sum + g.kill, 0) / s.gos);
      luck.append(row("Kills per Great One (average)", avg, null, "go"));
    }
    if (luck.childElementCount) parts.push(card("Your odds", luck));

    // Fur breakdown
    const furNames = Object.keys(s.furs).sort((a, b) => s.furs[b] - s.furs[a]);
    if (show.fur && furNames.length) {
      const max = s.furs[furNames[0]];
      const furs = el("div");
      for (const name of furNames) {
        const bar = el("div", "bar");
        const fill = el("i");
        fill.style.width = `${(s.furs[name] / max) * 100}%`;
        bar.append(fill);
        furs.append(row(name, s.furs[name], bar));
      }
      parts.push(card("Rare furs", furs));
    }

    // Great One history
    if (s.goList.length) {
      const gos = el("div");
      s.goList.forEach((g, i) => {
        const sub = el("div", "muted", formatDate(g.at) + (g.f ? ` · ${g.f}` : ""));
        gos.append(row(`#${i + 1}: on kill ${g.kill}`, "★", sub, "go"));
      });
      parts.push(card("Great Ones", gos));
    }

    box.replaceChildren(...parts);
  }

  // Overview of every species with activity
  const active = SPECIES
    .map((name) => ({ name, s: computeStats(name) }))
    .filter((x) => x.s.kills > 0)
    .sort((a, b) => b.s.kills - a.s.kills);
  $("overview").replaceChildren(
    ...active.map(({ name, s: st }) => {
      const li = el("li");
      const button = el("button");
      const meta = el("span", "meta", `${plural(st.kills, "kill")} · ${st.gos}★\ngrind ${st.grind.kills}`);
      meta.style.whiteSpace = "pre-line";
      button.append(el("span", "name", name), meta);
      button.addEventListener("click", () => {
        state.species = name;
        save();
        render();
        showView("hunt");
      });
      li.append(button);
      return li;
    })
  );
  $("overviewEmpty").hidden = active.length > 0;
}

function renderSettings() {
  document.querySelectorAll("[data-setting]").forEach((input) => {
    input.checked = !!state.show[input.dataset.setting];
  });
}

// ===================================================================
// 7. Wiring up the buttons
// ===================================================================
for (const name of SPECIES) {
  const option = el("option", "", name);
  option.value = name;
  $("species").append(option);
}

$("species").addEventListener("change", (e) => {
  state.species = e.target.value;
  save();
  render();
});

$("btnKill").addEventListener("click", () => addEvent("k"));

document.querySelectorAll(".btn-tag").forEach((button) => {
  button.addEventListener("click", () => {
    const type = button.dataset.type;
    if (type === "d" || !state.show.fur) {
      addEvent(type);
      return;
    }
    // Rare or Super Rare with fur tracking on: ask which fur.
    const picker = furPicker(state.species);
    openSheet({
      title: `${LABELS[type]} ${state.species}`,
      text: "Which fur? You can leave it blank.",
      content: picker.node,
      actions: [
        { label: "Cancel" },
        { label: "Log it", style: "primary", onClick: () => addEvent(type, picker.value()) },
      ],
    });
  });
});

$("btnGO").addEventListener("click", () => {
  const kill = computeStats(state.species).grind.kills + 1;
  const picker = state.show.fur ? furPicker(state.species) : null;
  openSheet({
    title: `★ Great One ${state.species}!`,
    text: `This logs it as kill ${kill} of your grind and starts a new grind at 0.`,
    content: picker ? picker.node : null,
    actions: [
      { label: "Cancel" },
      { label: "Log Great One", style: "gold", onClick: () => addEvent("g", picker ? picker.value() : "") },
    ],
  });
});

$("btnUndo").addEventListener("click", () => {
  const list = eventsFor(state.species);
  if (list.length) removeEvent(state.species, list[list.length - 1], true);
});

// Tabs
function showView(name) {
  document.querySelectorAll(".view").forEach((v) => { v.hidden = v.id !== `view-${name}`; });
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === name));
  window.scrollTo(0, 0);
}
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => showView(tab.dataset.view));
});

// Settings toggles
document.querySelectorAll("[data-setting]").forEach((input) => {
  input.addEventListener("change", () => {
    state.show[input.dataset.setting] = input.checked;
    save();
    render();
    keepAwake();
  });
});
if (!canWake) {
  $("awakeRow").hidden = true;
  $("awakeUnsupported").hidden = false;
}

// Tips
$("btnWelcome").addEventListener("click", () => {
  state.seenIntro = true;
  save();
  render();
});
$("btnShowTips").addEventListener("click", () => {
  state.seenIntro = false;
  // Show tips even if there's data: temporarily mark as unseen and jump to Hunt.
  save();
  render();
  $("welcome").hidden = false;
  showView("hunt");
});

// Backup: download
$("btnExport").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = el("a");
  a.href = url;
  a.download = `great-one-tracker-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Backup downloaded");
});

// Backup: restore
$("btnImport").addEventListener("click", () => $("importFile").click());
$("importFile").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  let restored;
  try {
    const raw = JSON.parse(await file.text());
    if (!raw || (raw.v !== 2 && !raw.counts && !raw.greatOnes)) throw new Error("not a backup");
    restored = migrate(raw);
  } catch (error) {
    toast("That file isn't a Great One Tracker backup");
    return;
  }
  openSheet({
    title: "Restore this backup?",
    text: "This replaces everything currently in the tracker.",
    actions: [
      { label: "Cancel" },
      {
        label: "Restore",
        style: "primary",
        onClick: () => { state = restored; save(); render(); toast("Backup restored"); },
      },
    ],
  });
});

// Reset
$("btnResetSpecies").addEventListener("click", () => {
  const species = state.species;
  openSheet({
    title: `Reset ${species}?`,
    text: "Deletes every kill, rare and Great One logged for this species. This can't be undone.",
    actions: [
      { label: "Cancel" },
      {
        label: "Reset species",
        style: "danger",
        onClick: () => { delete state.log[species]; save(); render(); toast(`${species} reset`); },
      },
    ],
  });
});

$("btnResetAll").addEventListener("click", () => {
  openSheet({
    title: "Reset everything?",
    text: "Deletes all species and settings. Download a backup first if you might want it back.",
    actions: [
      { label: "Cancel" },
      {
        label: "Delete everything",
        style: "danger",
        onClick: () => { state = freshState(); save(); render(); toast("Everything reset"); },
      },
    ],
  });
});

// Keep "5 min ago" labels fresh while the page is open.
setInterval(renderHunt, 60000);

// ===================================================================
// 8. First draw
// ===================================================================
save(); // stores old version-1 data in the new format
render();
keepAwake();
