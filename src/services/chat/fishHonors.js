"use strict";

const taipeiDay = now => new Date(now + 8*3600000).toISOString().slice(0,10);

class FishHonors {
  constructor(repository, changed) {
    this.repository = repository;
    this.changed = changed;
  }
  current(now) {
    const day = taipeiDay(now);
    if (this.state?.day !== day) {
      this.state = {day, first:null, raiders:new Set(), pending:new Set(), loaded:false, retryAt:0};
      this.changed();
    }
    return this.state;
  }
  async sync(now, first, raider) {
    const s = this.current(now);
    if (first && !s.first) s.candidate ??= first;
    if (raider && !s.raiders.has(raider)) s.pending.add(raider);
    if (s.writing || now < s.retryAt) return s.writing;
    if (s.loaded && !s.candidate && !s.pending.size) return;
    s.writing = (async () => {
      do {
        const batch = [...s.pending];
        const row = await this.repository.dailyHonors(s.day,s.candidate,batch);
        s.loaded = true;
        s.first = row?.first || null;
        if (s.first) s.candidate = null;
        s.raiders = new Set(row?.raiders);
        for (const key of batch) s.pending.delete(key);
        if (this.state === s) this.changed();
      } while (s.candidate || s.pending.size);
    })();
    try { await s.writing; }
    catch (err) { s.retryAt = Date.now()+5000; throw err; }
    finally { s.writing = null; }
  }
  flags(key) {
    return { firstIncense:this.state?.first === key, parachute:this.state?.raiders.has(key) || false };
  }
}
module.exports = { FishHonors, taipeiDay };
