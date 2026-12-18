"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const templates = process.argv[2] || path.join(os.homedir(), "Library/Application Support/OneComme/templates");
const assets = path.resolve(__dirname, "../src/web/public");

for (const name of ["preset/slim", "custom/otonashi-mahjong-chat"]) {
  const dir = path.join(templates, name);
  if (!fs.existsSync(dir)) continue;
  const index = path.join(dir, "index.html");
  let html = fs.readFileSync(index, "utf8");
  for (const [marker, addition] of [
    [':data-service="comment.service"', ':data-viewer-id="comment.data.userId"'],
    ['</head>', '<link rel="stylesheet" href="./chat-christmas.css" />'],
    ['</body>', '<script src="./onecomme-chat-frame.js"></script>'],
  ]) {
    if (html.includes(addition)) continue;
    if (!html.includes(marker)) throw new Error("無法辨識 OneComme 模板 " + index);
    html = html.replace(marker, addition + "\n    " + marker);
  }
  let css = fs.readFileSync(path.join(assets, "chat-christmas.css"), "utf8");
  for (const ornament of ["hat", "gift"]) {
    const source = "/uploads/items/christmas-2026/" + ornament + ".webp";
    const target = "holy-bells-" + ornament + ".webp";
    fs.copyFileSync(path.join(assets, source), path.join(dir, target));
    css = css.replace(source, "./" + target);
  }
  fs.writeFileSync(path.join(dir, "chat-christmas.css"), css);
  fs.copyFileSync(path.join(assets, "onecomme-chat-frame.js"), path.join(dir, "onecomme-chat-frame.js"));
  const staged = index + ".holy-bells-" + process.pid;
  fs.writeFileSync(staged, html);
  fs.renameSync(staged, index);
  console.log("Installed " + name);
}
