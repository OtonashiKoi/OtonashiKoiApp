"use strict";
const { AppError } = require("./errors");

const poolNames = { companions: "金幣夥伴", pets: "金幣寵物", starter: "新手卡包" };
const SUMMON_TICKETS = Object.entries(poolNames).flatMap(([pool, name]) => [
  { id: `summon-ticket-gold-${pool}-single`, name: `${name}單抽券`, pool, currency: "gold", count: 1 },
  { id: `summon-ticket-gold-${pool}-ten`, name: `${name}十連券`, pool, currency: "gold", count: 11 },
]);
const DIAMOND_FIVE = "summon-ticket-diamond-companions-five";
SUMMON_TICKETS.push({ id: DIAMOND_FIVE, name: "樂園星願券・五抽", pool: "companions", currency: "diamond", count: 5 });
SUMMON_TICKETS.push({ id: "summon-ticket-diamond-companions-ten", name: "樂園星願券・十抽", pool: "companions", currency: "diamond", count: 10 });
const byId = new Map(SUMMON_TICKETS.map(ticket => [ticket.id, ticket]));

function isDiamondTicket(id) {
  return byId.get(id)?.currency === "diamond";
}
function isSummonTicket(id) {
  return byId.has(id);
}
function assertUsableOutsideSummon(id) {
  if (isSummonTicket(id)) throw new AppError("INVALID_ARGUMENT", "請到抽卡區選擇對應卡池並使用抽券。", 400);
}
function validateTicket(id, currency, pool, count) {
  const ticket = byId.get(id);
  if (!ticket || currency !== ticket.currency || ticket.pool !== pool || ticket.count !== count)
    throw new AppError("SUMMON_TICKET_INVALID", "這張抽券無法用於此卡池或抽數。", 400);
}
function availableQuantity(entry) {
  if (!entry || entry.locked || !isSummonTicket(entry.itemId)) return 0;
  const count = entry.stackCount ?? 1;
  return Number.isSafeInteger(count) && count > 0 ? count : 0;
}
function ticketBalances(inventory = []) {
  const totals = Object.fromEntries(SUMMON_TICKETS.map(t => [t.id, 0]));
  for (const entry of inventory) {
    const available = availableQuantity(entry);
    if (available) totals[entry.itemId] += available;
  }
  return totals;
}
function spendTicket(inventory, id) {
  const index = inventory.findIndex(entry => entry?.itemId === id && availableQuantity(entry) > 0);
  if (index === -1) throw new AppError("SUMMON_TICKET_MISSING", "沒有可使用的專池抽券。", 409);
  const next = inventory.slice(), entry = next[index];
  const remaining = availableQuantity(entry) - 1;
  if (remaining) next[index] = { ...entry, stackCount: remaining };
  else next.splice(index, 1);
  return next;
}
module.exports = { DIAMOND_FIVE, isDiamondTicket, assertUsableOutsideSummon, SUMMON_TICKETS, isSummonTicket, validateTicket, ticketBalances, spendTicket };
