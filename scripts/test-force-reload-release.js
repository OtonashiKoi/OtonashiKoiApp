"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs");
const reload=require("../src/services/realtime/forceReloadState");
const realExists=fs.existsSync,realRead=fs.readFileSync;
try {
  for(const active of [true,false]) {
    fs.existsSync=()=>active;
    fs.readFileSync=(file)=>{assert.ok(file.endsWith(active?"/.app-current/index.html":"/app/index.html"));return `<script type="module" src="/assets/${active?'active':'fallback'}.js"></script>`;};
    assert.equal(reload.currentBuild(),`/assets/${active?'active':'fallback'}.js`);
  }
}finally{fs.existsSync=realExists;fs.readFileSync=realRead;}
console.log("PASS force reload follows atomic release; undeployed checkout retains fallback");
