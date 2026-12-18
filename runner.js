"use strict";

const sampleSelect = document.getElementById("sample");
const dosInput = document.getElementById("dosfile");
const dataInput = document.getElementById("datafiles");
const argsInput = document.getElementById("args");
const stdinBox = document.getElementById("stdin-box");
const stdinInput = document.getElementById("stdin");
const runButton = document.getElementById("run");
const stopButton = document.getElementById("stop");
const clearButton = document.getElementById("clear");
const statusEl = document.getElementById("status");
const outputEl = document.getElementById("output");

let worker = null;
let runId = 0;

function finish(message) {
  runId++;
  if (worker) worker.terminate();
  worker = null;
  runButton.disabled = false;
  stopButton.disabled = true;
  statusEl.textContent = message;
}

dosInput.addEventListener("change", () => {
  if (dosInput.files.length > 0) {
    statusEl.textContent = "Loaded binary: " + dosInput.files[0].name;
  }
});

sampleSelect.addEventListener("change", () => {
  dosInput.value = "";
  statusEl.textContent = "Selected sample: " + sampleSelect.value;
  if (sampleSelect.value.includes("test_mz.exe")) {
    argsInput.value = "MZTEST";
  } else if (argsInput.value === "MZTEST") {
    argsInput.value = "";
  }
  if (sampleSelect.value.includes("basic.com")) {
    stdinBox.open = true;
    if (!stdinInput.value.trim()) {
      stdinInput.value = '10 print "Hello from 8086 DOS!"\n20 a=6*7\n30 print a\nrun\nsystem\n';
    }
  }
});

clearButton.addEventListener("click", () => {
  outputEl.textContent = "";
});

runButton.addEventListener("click", async () => {
  runButton.disabled = true;
  stopButton.disabled = false;
  outputEl.textContent = "";
  statusEl.textContent = "Loading DOS binary...";
  const currentRun = ++runId;

  try {
    let binBytes;
    let progName;
    if (dosInput.files.length > 0) {
      const file = dosInput.files[0];
      progName = file.name;
      binBytes = await file.arrayBuffer();
    } else {
      progName = sampleSelect.value.split("/").pop();
      const resp = await fetch(sampleSelect.value);
      if (!resp.ok) throw new Error("Failed to fetch " + sampleSelect.value + " (" + resp.status + ")");
      binBytes = await resp.arrayBuffer();
    }
    if (currentRun !== runId) return;

    const extraFiles = [];
    const transfers = [binBytes];
    for (const df of dataInput.files) {
      const dbytes = await df.arrayBuffer();
      if (currentRun !== runId) return;
      extraFiles.push({ name: df.name, bytes: dbytes });
      transfers.push(dbytes);
    }

    const tail = (argsInput.value || "").trim();
    const progArgs = tail ? tail.split(/\s+/) : [];

    worker = new Worker("freedos-worker.js");
    worker.onmessage = ({ data }) => {
      if (currentRun !== runId) return;
      if (data.type === "output") outputEl.append(document.createTextNode(data.text));
      else if (data.type === "done") finish(data.message);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      if (currentRun === runId) finish("Error: " + event.message);
    };
    statusEl.textContent = "Running " + progName + "...";
    worker.postMessage({ bin: binBytes, progName, progArgs, extraFiles, stdin: stdinInput.value || "" }, transfers);
  } catch (error) {
    if (currentRun === runId) finish("Error: " + error.message);
  }
});

stopButton.addEventListener("click", () => finish("Stopped."));
