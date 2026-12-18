'use strict';
require('dotenv').config();
const assert = require('node:assert/strict');
const { MongoClient } = require('mongodb');
const { catalog, shardItem } = require('../src/shared/bossCompanions');

async function main() {
  const client = new MongoClient(process.env.MONGODB_URI);
  try {
    const db = client.db(process.env.MONGODB_DB_NAME);
    const items = db.collection('items');
    const desired = catalog.map(shardItem);
    const ids = desired.map(item => item.id);
    const read = () => items.find({id:{$in:ids}}).toArray();
    const verify = rows => {
      for (const row of rows) {
        const expected = desired.find(item => item.id === row.id);
        for (const [field,value] of Object.entries(expected)) assert.deepEqual(row[field],value,row.id + '.' + field);
      }
    };
    const rows = await read();
    verify(rows);
    const monsters = await db.collection('monsters').find({id:{$in:catalog.flatMap(b=>b.sources.map(s=>s.monsterId))}}).toArray();
    for (const source of catalog.flatMap(b => b.sources)) assert.ok(monsters.some(m=>m.id===source.monsterId && m.zone===source.zone && m.isBoss),source.name);
    if (process.argv.includes('--apply')) {
      await items.bulkWrite(desired.map(item=>({updateOne:{filter:{id:item.id},update:{$setOnInsert:item},upsert:true}})));
      const saved = await read();
      verify(saved); assert.equal(saved.length,desired.length);
      console.log('Verified '+saved.length+' registered boss shard definitions');
    } else console.log('Verified '+monsters.length+' boss sources. Existing definitions: '+rows.length+'; to register: '+(desired.length-rows.length));
  } finally { await client.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
