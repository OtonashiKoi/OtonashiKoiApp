# AGENTS Instructions

## Archive Policy
- `archive/` is an archive area.
- Do not read, search, analyze, modify, or use files under `archive/**` unless the user explicitly asks for it.
- If archive content is needed for troubleshooting, ask the user first.

## Slimming / Removal Policy
- For any cleanup, removal, or simplification that may delete files, code, dependencies, scripts, or assets:
- Explain what it is used for in plain language.
- Ask for user approval before removing it.
- Default behavior is keep-first, remove-later only after approval.

## Documentation Source of Truth
- Start documentation work from `docs/README.md`; it defines which files describe the current system and which files are only plans or historical snapshots.
- Runtime behavior is decided by executable code and current MongoDB configuration/data. A prose document must never override them.
- `docs/CURRENT_GAME_STATUS.md` is generated from code plus MongoDB. Refresh it with `npm run status:update`; do not hand-edit generated facts.
- After changing player-visible behavior, feature gates, routes, jobs, combat rules, or live-event rules, update the matching current document and run `npm run check:docs`.
- Plans, handoff notes, changelogs, benchmarks, and dated reports are context only. Do not use them as proof of current behavior unless current code confirms the claim.

## Player Restart Notice
- Use `npm run pm2:restart` for production restarts. Its prehook checks general player login. While login is closed, the hook logs the skip and the restart proceeds silently. While login is open, the hook must confirm delivery to Discord channel `1498608950671839263`. A failed check or delivery blocks the restart.
- Run the hook only once per restart. For direct PM2 restarts, run `node scripts/pre-pm2-restart-hotfix.js` first and require a successful exit. Static-file-only changes do not require a runtime restart.

## Production Update Workflow
- 《音無物語》是獨立作品，依下方橫向專案例外只發布 Demo，略過 Discord 公告與 `pre-pm2-restart-hotfix.js`。下方公告規則適用於《音無樂園》本體更新。
- 一般玩家開放登入後，每次正式更新都先通知 Discord 頻道 `1498608950671839263` 並確認送達。公告統一使用「遊戲即將更新，可能會短暫斷線，請記得重新整理。」需要重啟時沿用上方公告流程，同一次更新只通知一次。
- 使用者要求實作的更新，驗收通過後直接部署正式機並完成線上驗證。若該次明確指定只做預覽、測試或等候審核，依該次指示。
- Before any production update, including work from an older worktree, reread this file in the main checkout at `/Users/riuchen/Documents/otonashiKoi_game/AGENTS.md` and the current deployment section in `docs/SYSTEM_HARDENING.md` there. Do not assume another chat's instructions or an older worktree contain the latest workflow.
- Prepare changes, tests, builds, and any backup/compression work while production remains available, preferably in an isolated worktree. Keep the restart window limited to handing over to the prepared runtime.
- Respect the user's release approval boundary. If review/approval is pending, keep changes in testing until approval is given; an approval already given for the release need not be requested again.
- For an authorized backend release, follow the restart notice rule above and use `npm run pm2:restart` to restart only `equipmentGAME`. Keep `equipmentGateway` and `cloudflared` running during routine releases. Do not use `pm2 restart all`, or stop the gateway/tunnel as part of an ordinary game update.
- Preserve the gateway pause/drain/resume handshake and single-runtime lease protection. Do not delete or prematurely expire a lease to bypass startup waiting. Do not launch a test runtime against the production database or use start/dev prehooks that free production port 5566.
- For static SPA updates, build in `equipmentGAME-app` and use its atomic release workflow (`npm run build`, then `npm run deploy:no-build`); no backend restart is needed.
- Verify local and public health, relevant production APIs, and the updated player-facing behavior after release. During backend handover, record request errors and wait times; for static releases, verify served asset hashes. Report measured results without promising zero interruption or uninterrupted in-memory battles.


## 橫向專案例外

《音無物語》只維護、發布及驗收 [Demo](https://otonashikoi.org/story-demo/)，製作人與玩家使用同一版。依獨立專案 README 選取本次變更並預演，通過後直接發布到 `otonashi-story-demo`。不得先部署或同步舊的 `/static/little-otonashi/`、`little-otonashi-rescue` 或舊素材服務。保留既有資料與資源，不得複製測試帳號或角色資料。指定只預覽或暫緩發布時依當次指示。

每次《音無物語》正式更新後，驗證公開入口和本次變更，接著在 `~/Documents/小音無橫向冒險` 執行 `python3 -B tools/release_backup.py`，確認 GitHub 私人備份分支回讀成功。不要強推或將未發布的遊戲程式整批加入。變更素材時依獨立專案 README 驗證清單，與 Demo 同次發布並核對公開檔案。

《音無物語》（小音無橫向冒險）暫停使用所有開發用 SKILL，直到製作人明確要求啟用。僅此獨立作品優先適用這項指示，其他作品維持原規則。

## 玩家介面

新增或改版任何遊戲內功能時，依照 [圖片引導介面](docs/SCENIC_UI.md) 設計。以可點的遊戲圖像、狀態與主要操作組成首屏，規則與詳細資料按需展開。保留清楚的短標籤、必要數值與操作回饋。

玩家畫面發布前，依 game-ui-ux 的「音無樂園玩家畫面的文字檢查」查看手機首屏與點開後的樣子；先收起重複標題、狀態句與操作說明，再驗證玩家仍能辨認目標並完成主要操作。

角色素材經使用者確認定稿後，刪除該用途被取代的舊圖、縮圖與可取用的發布副本，移除素材清單中的舊版本。製作宣傳圖前核對正式角色資料所指的檔案，分別保留各型態及用途的定稿。

合作世界王「島島龜王」、「北風雀神・胡桃」、「爆走饅頭兔」屬原作者作品。戰鬥、卡面、夥伴、碎片與特寫沿用各用途的原始定稿；兔王沿用原始四幀 GIF。全套換畫風時排除這三隻。怪物使用梗圖時，保留原圖的主體、表情、姿勢、裁切與圖中文字。

## 遊戲開發技能

處理職業技能演出時，先查[開放職業技能演出追蹤](https://docs.google.com/document/d/16L12RReuOHUz6tcNXd0ZMB72rYUidaG_KTaodp0hQH0/edit)。每次實作、驗收或發布後，更新對應招式的日期、狀態、證據與下一步。只排入已開放轉職的職業。

依任務選用專案內的技能：

- 製作寵物家族、夥伴立繪與召喚圖時，使用 [create-game-assets](.agents/skills/create-game-assets/SKILL.md)，沿用已定稿的參考圖，並在玩家實際看到的尺寸檢查整組素材。
- 修改 PixiJS 首頁或戰鬥場景時，使用 [pixijs-rendering](.agents/skills/pixijs-rendering/SKILL.md)，依前端專案安裝的版本處理圖片載入、圖層、互動與資源釋放。
- 新增或改版玩家介面時，搭配 [game-ui-ux](.agents/skills/game-ui-ux/SKILL.md) 與上述圖片引導介面規格，驗收手機版面、主要操作及視窗開關後的鍵盤焦點。
