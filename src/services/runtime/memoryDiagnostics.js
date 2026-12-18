"use strict";
const fs = require('node:fs');
const path = require('node:path');
const v8 = require('node:v8');
const { PerformanceObserver, monitorEventLoopDelay } = require('node:perf_hooks');
const mb = n => Math.round(Number(n || 0) / 1048576 * 100) / 100;
const size = map => map?.size || 0;

// Count retained containers without serializing combat records or player data.
function liveCounts(engine) {
  const counts = {};
  for (const key of ['reports', 'rewardReports', 'zones', 'players', 'queues', 'results', 'vitals']) counts[key] = size(engine[key]);
  let logLines = 0, logChars = 0, events = 0, members = 0;
  const seen = new WeakSet();
  const countRecord = record => {
    if (!record || typeof record !== 'object' || seen.has(record)) return;
    seen.add(record);
    for (const line of record.roundLogs || []) {
      logLines++; if (typeof line === 'string') logChars += line.length;
    }
    events += Array.isArray(record.timeline) ? record.timeline.length : 0;
    countRecord(record.payload); countRecord(record.liveReport); countRecord(record.result);
  };
  for (const map of [engine.reports, engine.results, engine.rewardReports]) for (const record of map?.values() || []) countRecord(record);
  const rooms = [];
  for (const [zone, room] of engine.zones || []) {
    members += size(room.members);
    for (const actor of room.members?.values() || []) countRecord(actor);
    rooms.push({ zone, members: size(room.members) });
  }
  let sceneEvents = 0;
  for (const scene of engine.scene?.scenes?.values() || []) sceneEvents += scene.events?.length || 0;
  return { ...counts, members, logLines, logChars, timelineEvents: events, rooms,
    scenes: size(engine.scene?.scenes), watchers: size(engine.scene?.watchers), sceneEvents };
}

function startMemoryDiagnostics({ engine, bus, directory = path.resolve('logs/memory'), intervalMs = 10000 } = {}) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, `memory-${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}.jsonl`);
  const fd = fs.openSync(file, 'ax', 0o600);
  const maxBytes = 64 * 1048576; // Stop writing at cap; never delete prior evidence.
  let bytes = 0, previous = null, closed = false, warned = false;
  let gc = { count: 0, durationMs: 0, maxMs: 0 };
  const observer = new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      gc.count++; gc.durationMs += entry.duration; gc.maxMs = Math.max(gc.maxMs, entry.duration);
    }
  });
  observer.observe({ entryTypes: ['gc'] });
  const lag = monitorEventLoopDelay({ resolution: 20 }); lag.enable();
  const sample = reason => {
    if (closed) return;
    try {
      const started = performance.now(), raw = process.memoryUsage();
      const memory = Object.fromEntries(Object.entries(raw).map(([k, v]) => [`${k}MB`, mb(v)]));
      const resources = {};
      for (const type of process.getActiveResourcesInfo()) resources[type] = (resources[type] || 0) + 1;
      const row = { at: new Date().toISOString(), pid: process.pid, reason, uptimeSec: Math.round(process.uptime()),
        memory, deltaMB: previous ? Object.fromEntries(Object.keys(memory).map(k => [k, +(memory[k] - previous[k]).toFixed(2)])) : null,
        heapSpaces: v8.getHeapSpaceStatistics().map(s => ({ name: s.space_name, usedMB: mb(s.space_used_size), sizeMB: mb(s.space_size), physicalMB: mb(s.physical_space_size) })),
        gc, eventLoop: { p99Ms: +(lag.percentile(99) / 1e6).toFixed(2), maxMs: +(lag.max / 1e6).toFixed(2) }, resources,
        live: liveCounts(engine), playerEventChannels: bus.eventNames().length,
        playerEventListeners: bus.eventNames().reduce((sum, key) => sum + bus.listenerCount(key), 0) };
      row.sampleMs = +(performance.now() - started).toFixed(2);
      const line = JSON.stringify(row) + '\n', length = Buffer.byteLength(line);
      if (bytes + length <= maxBytes) { fs.writeSync(fd, line); bytes += length; }
      else if (!warned) { warned = true; console.warn('[MemoryTrace] file cap reached', file); }
      if (raw.rss >= 700 * 1048576 || reason !== 'interval') console.log('[MemoryTrace]', JSON.stringify({ at: row.at, reason, rssMB: memory.rssMB, heapUsedMB: memory.heapUsedMB, file }));
      previous = memory; gc = { count: 0, durationMs: 0, maxMs: 0 }; lag.reset();
    } catch (error) { console.warn('[MemoryTrace] sample failed:', error.message); }
  };
  const timer = setInterval(() => sample('interval'), intervalMs); timer.unref();
  const stop = () => {
    if (closed) return;
    sample('shutdown'); closed = true; clearInterval(timer); observer.disconnect(); lag.disable(); fs.closeSync(fd);
    process.off('exit', stop);
  };
  process.once('exit', stop);
  sample('start');
  return { sample, stop, file };
}
module.exports = { startMemoryDiagnostics, liveCounts };
