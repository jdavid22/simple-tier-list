import Sortable from "sortablejs";
import { toPng } from "html-to-image";
import "./style.css";

const STORAGE_KEY = "simple-tier-list:v1";
const MAX_IMAGE_DIM = 220; // px — thumbnails are downscaled to keep JSON/exports small

const DEFAULT_TIERS = [
  { label: "S", color: "#ff7f7f" },
  { label: "A", color: "#ffbf7f" },
  { label: "B", color: "#ffff7f" },
  { label: "C", color: "#7fff7f" },
  { label: "D", color: "#7fbfff" },
  { label: "E", color: "#7f7fff" },
  { label: "F", color: "#ff7fff" },
];

const els = {
  title: document.getElementById("title"),
  tierList: document.getElementById("tier-list"),
  pool: document.getElementById("pool"),
  fileInput: document.getElementById("file-input"),
  importInput: document.getElementById("import-input"),
  toggleTitles: document.getElementById("toggle-titles"),
};

/* ------------------------------------------------------------------ *
 * Rendering
 * ------------------------------------------------------------------ */

function makeItemEl({ id, name, src }) {
  const item = document.createElement("div");
  item.className = "item";
  item.dataset.id = id;
  item.dataset.name = name || "";
  item.dataset.src = src;
  item.title = name || "";

  const img = document.createElement("img");
  img.src = src;
  img.alt = name || "";
  item.appendChild(img);

  if (name) {
    const label = document.createElement("span");
    label.className = "item-name";
    label.textContent = name;
    item.appendChild(label);
  }

  const remove = document.createElement("button");
  remove.className = "remove";
  remove.textContent = "×";
  remove.title = "Remove";
  remove.addEventListener("click", (e) => {
    e.stopPropagation();
    item.remove();
    refreshPoolPlaceholder();
    save();
  });
  item.appendChild(remove);

  return item;
}

function makeTierRow(tier, index) {
  const row = document.createElement("div");
  row.className = "tier-row";

  const label = document.createElement("div");
  label.className = "tier-label";
  label.contentEditable = "true";
  label.spellcheck = false;
  label.textContent = tier.label;
  label.style.background = tier.color;
  label.addEventListener("blur", save);

  const zone = document.createElement("div");
  zone.className = "drop-zone";
  zone.dataset.tier = String(index);

  row.appendChild(label);
  row.appendChild(zone);
  return { row, zone };
}

function renderTiers(tiers) {
  els.tierList.innerHTML = "";
  const zones = [];
  tiers.forEach((tier, i) => {
    const { row, zone } = makeTierRow(tier, i);
    els.tierList.appendChild(row);
    zones.push(zone);
  });
  return zones;
}

function refreshPoolPlaceholder() {
  const hasItems = els.pool.querySelector(".item");
  const placeholder = els.pool.querySelector(".empty-pool");
  if (!hasItems && !placeholder) {
    const p = document.createElement("div");
    p.className = "empty-pool";
    p.textContent =
      "No images yet — click “Add Images”, drop image files here, or import a JSON template.";
    els.pool.appendChild(p);
  } else if (hasItems && placeholder) {
    placeholder.remove();
  }
}

/* ------------------------------------------------------------------ *
 * Drag-and-drop wiring
 * ------------------------------------------------------------------ */

const sortableOpts = {
  group: "tier-items",
  animation: 150,
  ghostClass: "sortable-ghost",
  dragClass: "sortable-drag",
  onSort: save,
};

function wireSortables(zones) {
  zones.forEach((zone) => new Sortable(zone, sortableOpts));
  new Sortable(els.pool, {
    ...sortableOpts,
    onAdd: () => refreshPoolPlaceholder(),
    onRemove: () => refreshPoolPlaceholder(),
    onSort: () => {
      refreshPoolPlaceholder();
      save();
    },
  });
}

/* ------------------------------------------------------------------ *
 * Image import (files -> downscaled data URIs)
 * ------------------------------------------------------------------ */

function fileToItem(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(
          1,
          MAX_IMAGE_DIM / Math.max(img.width, img.height)
        );
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        const src = canvas.toDataURL("image/png");
        const name = file.name.replace(/\.[^.]+$/, "");
        resolve({ id: crypto.randomUUID(), name, src });
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function addFiles(fileList) {
  const files = [...fileList].filter((f) => f.type.startsWith("image/"));
  if (!files.length) return;
  const items = await Promise.all(files.map(fileToItem));
  for (const data of items) els.pool.appendChild(makeItemEl(data));
  refreshPoolPlaceholder();
  save();
}

/* ------------------------------------------------------------------ *
 * State serialization
 * ------------------------------------------------------------------ */

function buildState() {
  const tiers = [...els.tierList.querySelectorAll(".tier-row")].map((row) => ({
    label: row.querySelector(".tier-label").textContent.trim(),
    color: row.querySelector(".tier-label").style.background,
  }));

  const readItems = (container) =>
    [...container.querySelectorAll(".item")].map((el) => ({
      id: el.dataset.id,
      name: el.dataset.name,
      src: el.dataset.src,
    }));

  const placements = [...els.tierList.querySelectorAll(".drop-zone")].map(
    (zone) => readItems(zone)
  );

  return {
    version: 1,
    title: els.title.value.trim(),
    showTitles: els.toggleTitles.checked,
    tiers,
    placements, // array aligned with tiers: items in each tier
    pool: readItems(els.pool),
  };
}

function applyState(state) {
  els.title.value = state.title || "My Tier List";
  setShowTitles(state.showTitles !== false); // default on
  const tiers = state.tiers?.length ? state.tiers : DEFAULT_TIERS;
  const zones = renderTiers(tiers);

  // Place items into their tiers (if placement data exists)
  if (Array.isArray(state.placements)) {
    state.placements.forEach((items, i) => {
      if (!zones[i]) return;
      items.forEach((data) => zones[i].appendChild(makeItemEl(data)));
    });
  }

  // Pool / unranked items. Support legacy "items" field too.
  els.pool.innerHTML = "";
  const poolItems = state.pool || state.items || [];
  poolItems.forEach((data) =>
    els.pool.appendChild(
      makeItemEl({ id: data.id || crypto.randomUUID(), ...data })
    )
  );

  refreshPoolPlaceholder();
  wireSortables(zones);
}

/* ------------------------------------------------------------------ *
 * Persistence
 * ------------------------------------------------------------------ */

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(buildState()));
    } catch (err) {
      console.warn("Could not save to localStorage:", err);
    }
  }, 200);
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.warn("Could not read saved state:", err);
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * Import / export
 * ------------------------------------------------------------------ */

function exportJson() {
  const state = buildState();
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: "application/json",
  });
  downloadBlob(blob, slugify(state.title) + ".json");
}

function importJson(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const state = JSON.parse(reader.result);
      applyState(state);
      save();
    } catch (err) {
      alert("That file isn't a valid tier list JSON.");
      console.error(err);
    }
  };
  reader.readAsText(file);
}

async function exportPng() {
  // Render the tier list grid (not the pool) to a PNG.
  const node = els.tierList;
  try {
    const dataUrl = await toPng(node, {
      pixelRatio: 2,
      backgroundColor: "#000000",
    });
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    downloadBlob(blob, slugify(els.title.value) + ".png");
  } catch (err) {
    alert("Couldn't export the image. See the console for details.");
    console.error(err);
  }
}

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

function setShowTitles(on) {
  els.toggleTitles.checked = on;
  document.body.classList.toggle("hide-titles", !on);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function slugify(text) {
  return (
    (text || "tier-list")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "tier-list"
  );
}

/* ------------------------------------------------------------------ *
 * Event listeners
 * ------------------------------------------------------------------ */

els.fileInput.addEventListener("change", (e) => {
  addFiles(e.target.files);
  e.target.value = "";
});

els.importInput.addEventListener("change", (e) => {
  if (e.target.files[0]) importJson(e.target.files[0]);
  e.target.value = "";
});

document.getElementById("export-json").addEventListener("click", exportJson);
document.getElementById("export-png").addEventListener("click", exportPng);
els.title.addEventListener("input", save);
els.toggleTitles.addEventListener("change", () => {
  setShowTitles(els.toggleTitles.checked);
  save();
});

document.getElementById("reset").addEventListener("click", () => {
  if (confirm("Clear all images and reset tiers? This can't be undone.")) {
    localStorage.removeItem(STORAGE_KEY);
    applyState({ title: "My Tier List", tiers: DEFAULT_TIERS });
  }
});

// Drag image files from the desktop onto the pool.
["dragenter", "dragover"].forEach((evt) =>
  els.pool.addEventListener(evt, (e) => {
    if (e.dataTransfer?.types.includes("Files")) {
      e.preventDefault();
      els.pool.classList.add("drag-over");
    }
  })
);
["dragleave", "drop"].forEach((evt) =>
  els.pool.addEventListener(evt, (e) => {
    if (evt === "drop") e.preventDefault();
    els.pool.classList.remove("drag-over");
  })
);
els.pool.addEventListener("drop", (e) => {
  if (e.dataTransfer?.files?.length) {
    e.preventDefault();
    addFiles(e.dataTransfer.files);
  }
});

/* ------------------------------------------------------------------ *
 * Boot
 * ------------------------------------------------------------------ */

applyState(load() || { title: "My Tier List", tiers: DEFAULT_TIERS });
