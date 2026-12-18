'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { MongoClient } = require('mongodb');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createCompanionRepository } = require('../src/adapters/mongo/createCompanionRepository');
const { CompanionService } = require('../src/services/companion/companionService');
const { acquireWebBattle, isWebBattleActive } = require('../src/services/progress/battleLock');
const { createCompanion, freshState } = require('../src/shared/ownedCompanions');
const { isAppError } = require('../src/shared/errors');

async function run() {
  const mongo = await MongoMemoryServer.create();
  const client = new MongoClient(mongo.getUri());
  try {
    const db = client.db('companion_deploy_lock');
    const repo = createCompanionRepository(name => db.collection(name));
    const service = new CompanionService(repo, { battleActive: isWebBattleActive });
    const player = 'lineup-test';
    const state = freshState();
    state.roster = [createCompanion('egret'), createCompanion('healer')];
    state.deployed = [state.roster[0].id];
    await db.collection('progress').insertOne({ playerId: player, ownedCompanions: state });
    const request = { ids: [state.roster[1].id], operationId: randomUUID() };
    const deploy = () => service.command(player, 'deploy', request);
    const verifyLocked = async () => {
      await assert.rejects(deploy, error => isAppError(error) && error.status === 409 &&
        error.code === 'COMPANION_INVALID' && error.message.includes('若已脫離戰鬥，請稍候再試'));
      assert.deepEqual((await repo.read(player)).ownedCompanions, state);
    };
    const lock = acquireWebBattle(player);
    assert.ok(lock.ok);
    await verifyLocked();
    const setRow = (id, row, operationId = randomUUID()) => service.command(player, 'formation-row', {id, row, operationId});
    await assert.rejects(setRow('owner', 2), /戰鬥/);
    lock.hold(5000);
    await verifyLocked();
    lock.release();
    assert.deepEqual((await deploy()).deployed, request.ids);
    assert.deepEqual((await deploy()).deployed, request.ids);
    assert.equal((await repo.read(player)).ownedCompanions.revision, 1);
    assert.equal((await service.view(player)).player.row, 1);
    const op = randomUUID();
    await setRow('owner', 2, op);
    await setRow('owner', 2, op);
    await setRow(request.ids[0], 0);
    await assert.rejects(setRow('owner', '2'), /前、中或後排/);
    await assert.rejects(setRow(state.roster[0].id, 1), /出戰/);
    await assert.rejects(setRow('foreign-id', 0));
    const saved = await service.view(player);
    assert.equal(saved.revision, 3);
    assert.equal(saved.player.row, 2);
    assert.equal(saved.roster.find(c => c.id === request.ids[0]).row, 0);
    const formation = await service.battleFormation(player);
    assert.equal(formation.ownerRow, 2);
    assert.equal(formation.companions[0].row, 0);
    console.log('PASS saved formation, battle snapshot, old defaults, validation and idempotency');
    console.log('PASS battle lock, retreat hold, unchanged lineup and retry after unlock');
  } finally {
    await client.close();
    await mongo.stop();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
