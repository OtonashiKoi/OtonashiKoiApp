"use strict";

const { randomUUID } = require("node:crypto");
const { floatMinutes } = require("./liveCoinCatalog");
const period = floatMinutes * 60000;

// The school owns these clocks. Opening a shop or an OBS source cannot start one.
class FishFloatRewards {
  constructor() {
    this.runs = new Map();
    this.pending = new Map();
    this.retryAt = 0;
  }

  accrue(run, now) {
    const until = Math.max(...run.members.values());
    const periods = Math.floor((Math.min(now, until) - run.start) / period);
    if (periods > run.periods) {
      run.periods = periods;
      this.pending.set(run.id, { id:run.id, key:run.key, periods });
    }
    return until;
  }

  touch(fish, at, idleMs) {
    const owner = fish.owner || fish.key;
    // Preserve the guest's clock when their Discord binding first resolves.
    const guestRun = this.runs.get(fish.key);
    if (owner !== fish.key && guestRun) {
      if (this.runs.has(owner)) this.leave(fish.key, fish.key, at);
      else {
        this.runs.delete(fish.key);
        this.runs.set(owner, guestRun);
      }
    }
    if (fish.floatOwner && fish.floatOwner !== owner) this.leave(fish.floatOwner, fish.key, at);
    fish.floatOwner = owner;
    let run = this.runs.get(owner);
    if (!run || this.accrue(run, at) < at) {
      run = { id:"float:"+randomUUID(), key:fish.key, start:at, periods:0, members:new Map() };
      this.runs.set(owner, run);
    }
    run.members.set(fish.key, at + idleMs);
  }

  leave(owner, key, now) {
    const run = this.runs.get(owner);
    if (!run || !run.members.has(key)) return;
    this.accrue(run, now);
    run.members.delete(key);
    if (!run.members.size) this.runs.delete(owner);
  }

  advance(now, ended = false) {
    for (const [owner, run] of this.runs) {
      const until = this.accrue(run, now);
      if (ended || until <= now) this.runs.delete(owner);
    }
  }

  async flush(repo, now) {
    if (!this.pending.size || now < this.retryAt) return;
    const rows = [...this.pending.values()];
    try {
      await repo.creditFloating(rows);
      for (const row of rows) {
        if (this.pending.get(row.id) === row) this.pending.delete(row.id);
      }
    } catch (err) {
      this.retryAt = now + 5000;
      console.warn("[OBS fish] 漂浮獎勵等待重試", err.message);
    }
  }
}

module.exports = { FishFloatRewards };
