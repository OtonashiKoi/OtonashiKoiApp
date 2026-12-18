"use strict";

function creditHealing(team, id, value) {
  if (value <= 0) return;
  const source = team?.find(actor => actor.id === id);
  if (source) source.healing += value;
}

function battleReport(team) {
  if (!team?.length) return undefined;
  return team.map(({ id, isOwner, name, damage, healing }) => ({
    id, isOwner, name, damage: Math.round(damage), healing: Math.round(healing),
  }));
}

module.exports = { creditHealing, battleReport };
