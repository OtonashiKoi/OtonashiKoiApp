"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

// PM2's daemon may still have the previous PATH. Resolve the interpreter
// explicitly so a later restart cannot silently return to an unsafe runtime.
function resolveGameNodeRuntime() {
  const minimum = fs.readFileSync(path.join(__dirname, "../../.node-version"), "utf8").trim();
  const managed = path.join(os.homedir(), ".otonashikoi-runtime",
    `node-v${minimum}-${process.platform}-${process.arch}`, "bin", "node");
  const executable = process.env.GAME_NODE_EXECUTABLE
    || (fs.existsSync(managed) ? managed : process.execPath);
  const actual = execFileSync(executable, ["-p", "process.versions.node"], { encoding: "utf8" }).trim();
  const required = minimum.split(".").map(Number);
  const version = actual.split(".").map(Number);
  const supported = version[0] === required[0]
    && (version[1] > required[1] || (version[1] === required[1] && version[2] >= required[2]));
  if (!supported) throw new Error(`Game runtime requires Node.js ^${minimum}; got ${actual}. Set GAME_NODE_EXECUTABLE to a patched Node.js binary.`);
  return executable;
}

module.exports = { resolveGameNodeRuntime };
