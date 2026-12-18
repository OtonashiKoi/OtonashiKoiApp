"use strict";
const assert = require("node:assert/strict");
const http = require("node:http");
const zlib = require("node:zlib");
const tls = require("node:tls");
const { randomBytes } = require("node:crypto");
const { resolveGameNodeRuntime } = require("./lib/game-node-runtime");

async function main() {
  const runtime = resolveGameNodeRuntime();
  assert.equal(require("node:child_process").execFileSync(runtime, ["-p", "process.versions.node"],
    { encoding: "utf8" }).trim(), process.versions.node);
  const proxyaddr = require("proxy-addr");
  assert.equal(proxyaddr.compile(["::ffff:10.0.0.0/8"])("203.0.113.7"), false,
    "malformed mapped subnet must not trust every IPv4 address");
  assert.equal(proxyaddr.compile(["::ffff:10.0.0.0/104"])("10.1.2.3"), true);
  assert.equal(proxyaddr.compile(["::ffff:10.0.0.0/104"])("203.0.113.7"), false);
  assert.ok(tls.checkServerIdentity("１２７.０.０.１", { subjectaltname: "IP Address:127.0.0.1" }),
    "noncanonical hostname must not authenticate as an IP SAN");
  const data = randomBytes(256 * 1024);
  assert.deepEqual(zlib.brotliDecompressSync(zlib.brotliCompressSync(data)), data);

  // Observe native stream lifecycle after a real client abort, rather than
  // relying on noisy RSS measurements or merely checking a package version.
  const descriptor = Object.getOwnPropertyDescriptor(zlib, "createGzip");
  const streams = [];
  Object.defineProperty(zlib, "createGzip", { ...descriptor, value(...args) {
    const stream = descriptor.value(...args); streams.push(stream); return stream;
  } });
  const express = require("express");
  const app = express();
  app.use(require("compression")());
  app.get("/abort", (_req, res) => {
    res.type("text/plain");
    const timer = setInterval(() => res.write(data), 5);
    res.once("close", () => clearInterval(timer));
  });
  const server = await new Promise(resolve => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const url = `http://127.0.0.1:${server.address().port}/abort`;
    for (let n = 0; n < 8; n++) {
      await new Promise((resolve, reject) => {
        const req = http.get(url, { headers: { "Accept-Encoding": "gzip" } }, res => {
          assert.equal(res.headers["content-encoding"], "gzip");
          res.once("data", () => { res.destroy(); resolve(); });
          res.on("error", error => { if (error.code !== "ECONNRESET") reject(error); });
        });
        req.on("error", reject);
        req.setTimeout(3000, () => req.destroy(Error("compressed response timed out")));
      });
    }
    const until = Date.now() + 3000;
    while (streams.some(stream => !stream.destroyed) && Date.now() < until) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(streams.length, 8);
    assert.ok(streams.every(stream => stream.destroyed), "client abort must destroy every native zlib stream");
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    Object.defineProperty(zlib, "createGzip", descriptor);
  }
  console.log("PASS: patched runtime selection, TLS hostname rejection, Brotli round trip, proxy trust subnets, eight aborted compression streams released");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
