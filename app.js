import { Client } from "https://cdn.jsdelivr.net/npm/@gradio/client/dist/index.min.js";

const SPACE = "rubaet231/Blast_Classification";

const $ = (id) => document.getElementById(id);
const fileInput = $("file"), drop = $("drop"), preview = $("preview"), dropText = $("dropText");
const predictBtn = $("predictBtn"), clearBtn = $("clearBtn");
const statusEl = $("status"), resultEl = $("result");

let client = null, currentFile = null, busy = false;

const setStatus = (t) => (statusEl.textContent = t);
const updateButtons = () => (predictBtn.disabled = !client || !currentFile || busy);

// Keep retrying while the Hugging Face Space wakes up from sleep
async function connect() {
  const start = Date.now();
  const MAX_WAIT = 10 * 60 * 1000; // give up after 10 minutes
  for (let attempt = 1; ; attempt++) {
    try {
      client = await Client.connect(SPACE);
      setStatus("Ready — upload a rice leaf image");
      break;
    } catch (e) {
      console.error(e);
      const secs = Math.round((Date.now() - start) / 1000);
      if (Date.now() - start > MAX_WAIT) {
        setStatus("Server could not start. Please refresh the page later.");
        break;
      }
      setStatus(`⏳ Server is waking up… please wait (${secs}s)`);
      await new Promise((r) => setTimeout(r, 10000));
    }
  }
  updateButtons();
}

function setFile(file) {
  if (!file || !file.type.startsWith("image/")) return;
  currentFile = file;
  preview.src = URL.createObjectURL(file);
  preview.hidden = false;
  dropText.hidden = true;
  resultEl.hidden = true;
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
  resultEl.hidden = true;
  if (client) setStatus("Ready — upload a rice leaf image");
  updateButtons();
});

// Map the backend's detailed text to one simple label
function label(text) {
  const t = (text || "").toUpperCase();
  if (t.includes("NOT A RICE LEAF")) return ["Not a Rice Leaf", "other"];
  if (t.includes("NON-BLAST")) return ["Healthy / Non-Blast", "ok"];
  if (t.includes("BLAST")) return ["Leaf Blast", "blast"];
  return null;
}

predictBtn.addEventListener("click", async () => {
  if (!client || !currentFile || busy) return;
  busy = true; updateButtons();
  resultEl.hidden = true;
  setStatus("⏳ Predicting… this may take 1–3 minutes.");
  let final = null;
  try {
    const job = client.submit("/predict_disease", { image: currentFile });
    for await (const msg of job) {
      if (msg.type === "data") {
        const l = label(msg.data[0]);
        if (l) final = l;
      }
      if (msg.type === "status") {
        if (msg.stage === "error") throw new Error(msg.message || "Server error");
        if (msg.stage === "complete") break;
      }
    }
    if (!final) throw new Error("No prediction returned");
    resultEl.textContent = `Predicted Result = ${final[0]}`;
    resultEl.className = `result ${final[1]}`;
    resultEl.hidden = false;
    setStatus("");
  } catch (e) {
    console.error(e);
    setStatus("Error: " + (e.message || e));
  } finally {
    busy = false; updateButtons();
  }
});

connect();
