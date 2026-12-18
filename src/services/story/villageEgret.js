"use strict";
const { AppError } = require("../../shared/errors");

const chapterId = "event-village-egret";
function eligible(progress) {
  return Boolean(progress);
}
function assertReadPath(nodes, path) {
  const invalid = () => { throw new AppError("STORY_PATH_INVALID", "請重新進入活動，完成對話與選項後再結束章節。", 409); };
  if (!Array.isArray(path) || !path.length || path.length > nodes.length * 4) invalid();
  function nextVisible(index) {
    let steps = 0;
    while (nodes[index]?.condSkip) {
      if (++steps > nodes.length) invalid();
      index = nodes[index].jumpToIndex ?? index + 1;
    }
    return index;
  }
  let next = nextVisible(0), chose = false;
  for (const [step, index] of path.entries()) {
    if (!Number.isInteger(index) || index !== next || !nodes[index]) invalid();
    const node = nodes[index];
    if (node.type === "choice") {
      const target = path[step + 1] ?? nodes.length;
      if (!node.options.some(option => nextVisible(option.jumpToIndex ?? index + 1) === target)) invalid();
      chose = true;
      next = target;
    } else next = nextVisible(node.jumpToIndex ?? index + 1);
  }
  if (!chose || next !== nodes.length) invalid();
}
module.exports = { chapterId, eligible, assertReadPath };
