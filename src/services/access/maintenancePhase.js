"use strict";

function maintenancePhase(state, now = Date.now()) {
  if (state.openAt && now < Date.parse(state.openAt)) return "pre_open";
  if (state.enabled === true || (state.activateAt && now >= Date.parse(state.activateAt))) return "closed";
  return "open";
}

module.exports = { maintenancePhase };
