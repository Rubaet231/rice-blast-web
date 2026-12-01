import { Client } from "https://cdn.jsdelivr.net/npm/@gradio/client/dist/index.min.js";

// Hugging Face Space that runs the model
const SPACE = "rubaet231/Blast_Classification";

const $ = (id) => document.getElementById(id);
const fileInput = $("file"), drop = $("drop"), preview = $("preview"), dropText = $("dropText");
const predictBtn = $("predictBtn"), clearBtn = $("clearBtn"), xaiBtn = $("xaiBtn");
const statusEl = $("status"), resultCard = $("resultCard");

let client = null;
let currentFile = null;
let busy = false;

const setStatus = (t) => (statusEl.textContent = t);
const imgUrl = (v) => (v && (v.url || v.path)) || "";
const stripMd = (t) => (t || "").replace(/[*_#`]/g, "").trim();

async function connect() {
  try {
    client = await Client.connect(SPACE);
    setStatus("🟢 Ready — upload a rice leaf image");
  } catch (e) {
    console.error(e);
    setStatus("🔴 Could not reach the model server. It may be waking up — refresh in a minute.");
  }
  updateButtons();
}

function updateButtons() {
  predictBtn.disabled = !client || !currentFile || busy;
  xaiBtn.disabled = !client || busy;
}

function setFile(file) {
  if (!file || !file.type.startsWith("image/")) return;
  currentFile = file;
  preview.src = URL.createObjectURL(file);
  preview.hidden = false;
  dropText.hidden = true;
  resultCard.hidden = true;
  updateButtons();
}

fileInput.addEventListener("change", () => setFile(fileInput.files[0]));
["dragenter", "dragover"].forEach((ev) =>
  drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((ev) =>
  drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", (e) => setFile(e.dataTransfer.files[0]));
window.addEventListener("paste", (e) => {
  const item = [...e.clipboardData.items].find((i) => i.type.startsWith("image/"));
  if (item) setFile(item.getAsFile());
});

clearBtn.addEventListener("click", () => {
  currentFile = null;
  fileInput.value = "";
  preview.hidden = true;
  dropText.hidden = false;
  resultCard.hidden = true;
  if (client) setStatus("🟢 Ready — upload a rice leaf image");
  updateButtons();
});

function showResult(data) {
  const [text, md, overlay, masks, best] = data;
  resultCard.hidden = false;
  $("resultText").textContent = text || "";
  if (md) setStatus(stripMd(md));

  const badge = $("badge");
  const up = (text || "").toUpperCase();
  if (up.includes("NON-BLAST") || up.includes("NON BLAST") || up.includes("HEALTHY")) {
    badge.className = "badge ok"; badge.textContent = "✅ NON-BLAST";
  } else if (up.includes("BLAST")) {
    badge.className = "badge blast"; badge.textContent = "⚠️ BLAST DETECTED";
  } else {
    badge.className = "badge other"; badge.textContent = "ℹ️ " + ((text || "").split("\n")[0] || "Result");
  }
  $("overlay").src = imgUrl(overlay);
  $("masks").src = imgUrl(masks);
  $("best").src = imgUrl(best);
}

predictBtn.addEventListener("click", async () => {
  if (!client || !currentFile || busy) return;
  busy = true; updateButtons();
  $("xaiGrid").hidden = true;
  setStatus("⏳ Analysing… this can take 1–3 minutes on the free server.");
  const t0 = Date.now();
  try {
    const job = client.submit("/predict_disease", { image: currentFile });
    for await (const msg of job) {
      if (msg.type === "data") showResult(msg.data);
      if (msg.type === "status") {
        if (msg.stage === "error") throw new Error(msg.message || "Server error");
        if (msg.queue && msg.position != null) setStatus(`⏳ In queue (position ${msg.position + 1})…`);
        if (msg.stage === "complete") break;
      }
    }
    setStatus(statusEl.textContent + `\n⏱️ ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  } catch (e) {
    console.error(e);
    setStatus("🔴 Error: " + (e.message || e));
  } finally {
    busy = false; updateButtons();
  }
});

xaiBtn.addEventListener("click", async () => {
  if (!client || busy) return;
  busy = true; updateButtons();
  setStatus("⏳ Generating Grad-CAM…");
  try {
    const res = await client.predict("/generate_xai", {});
    const [cam, campp, md] = res.data;
    $("cam").src = imgUrl(cam);
    $("campp").src = imgUrl(campp);
    $("xaiGrid").hidden = false;
    setStatus(stripMd(md) || "✅ Grad-CAM ready");
  } catch (e) {
    console.error(e);
    setStatus("🔴 Error: " + (e.message || e));
  } finally {
    busy = false; updateButtons();
  }
});

connect();
