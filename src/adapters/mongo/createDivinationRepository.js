function createDivinationRepository({ collection }) {
  const cases = () => collection('divinationCases');
  const entries = () => collection('divinationEntries');
  return {
    async issueEntry(doc) { await (await entries()).insertOne(doc); },
    async consumeEntry(hash, now) {
      return (await entries()).findOneAndUpdate(
        { _id: hash, usedAt: null, expiresAt: { $gt: now } },
        { $set: { usedAt: now } }, { returnDocument: 'after' }
      );
    },
    async insert(doc) {
      try { await (await cases()).insertOne(doc); return doc; }
      catch (error) {
        if (error.code !== 11000) throw error;
        const existing = await this.find(doc._id);
        if (existing) return existing;
        throw error;
      }
    },
    async find(id) { return (await cases()).findOne({ _id: id }); },
    async findMonthly(ownerId, monthlyPeriod) {
      const [year, month] = monthlyPeriod.split('-').map(Number);
      const start = new Date(Date.UTC(year, month - 1, 1) - 8 * 60 * 60 * 1000).toISOString();
      const end = new Date(Date.UTC(year, month, 1) - 8 * 60 * 60 * 1000).toISOString();
      return (await cases()).findOne({ ownerId, $or: [{ monthlyPeriod }, { createdAt: { $gte: start, $lt: end } }] });
    },
    async list(filter) {
      return (await cases()).find(filter).sort({ updatedAt: -1 }).limit(100).toArray();
    },
    async change(id, revision, set, extra = {}) {
      return (await cases()).findOneAndUpdate(
        { _id: id, revision, ...extra },
        { $set: { ...set, updatedAt: new Date().toISOString() }, $inc: { revision: 1 } },
        { returnDocument: 'after' }
      );
    },
    async deliveryState(id, eventId, from, set) {
      const fields = Object.fromEntries(Object.entries(set).map(([k, v]) => [`deliveries.$.${k}`, v]));
      return (await cases()).findOneAndUpdate(
        { _id: id, deliveries: { $elemMatch: { id: eventId, status: { $in: from } } } },
        { $set: fields, $inc: { revision: 1 } }, { returnDocument: 'after' }
      );
    },
    async deliveryTarget(id, eventId, channelId) {
      return this.deliveryState(id, eventId, ['sending'], { channelId });
    },
    async setDiscordLink(id, url) {
      await (await cases()).updateOne({ _id: id }, { $set: { discordUrl: url } });
    }
  };
}
async function ensureDivinationIndexes(db) {
  await Promise.all([
    db.collection('divinationCases').createIndex({ ownerId: 1, updatedAt: -1 }),
    db.collection('divinationCases').createIndex({ status: 1, updatedAt: -1 }),
    db.collection('divinationCases').createIndex({ ownerId: 1, monthlyPeriod: 1 }, { unique: true, name: 'one_divination_per_owner_month', partialFilterExpression: { monthlyQuota: true } }),
    db.collection('divinationEntries').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  ]);
}
module.exports = { createDivinationRepository, ensureDivinationIndexes };
