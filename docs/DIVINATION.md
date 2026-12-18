# 問卦室與解卦工作台

## Discord 工具機器人拆分（2026-12-02）

正式問卦由「音無醬DC小幫手」（Application ID `1577564272870031430`）提供。PM2 程序 `otonashiDiscordTools` 從 `~/Documents/otonashi-discord-tools` 啟動，Cloudflare 直接將正式網域的 `/divination`、`/admin/divination`、`/api/divination` 及子路徑交給本機 5579。遊戲設定 `DISCORD_TOOLS_OWNS_DIVINATION=1`，原 Bot 保留 13 個遊戲指令。新 Bot 的 `/問卦` 為 `1577567112245813340`，`/解卦` 為 `1577567113747505233`。獨立服務沿用原案件及每月額度。工作台沿用原密碼並建立專用管理員 session，先前以舊 Bot 登入的會員可再取一次入口。

正式驗證包含 Discord 權限與兩個應用程式的指令清單、公開入口交換、會員表單、2026-12 額度、後台登入與匿名管理 API 401。驗證未建立正式測試案件。公開與私人發送、匿名通知及重試已在隔離環境驗證。遊戲重啟期間，公開工具 health 共 38/38 次回傳 200，最長 949 ms。整段交接的公開遊戲 health 191/191 次成功、最長 1,597 ms，本機遊戲閘道 436/436 次成功，直連遊戲程序有 6 次失敗。本機工具探針於分流啟用前的工具重啟期間有 26 次失敗。部署備份與量測位於 `~/Documents/game-backups/discord-tools-live-20261202-kMMg1k/`。

> 狀態：2026-10-16 已正式部署至 https://otonashikoi.org。`/問卦` 已註冊，僅接受頻道 `1314063039523328081` 的互動；提問頁與解卦後台已公開驗證。

## 使用流程

在 Discord 頻道 `1314063039523328081` 使用 `/問卦`，機器人以 ephemeral 訊息提供專屬連結。連結的登入憑證放在 URL fragment，30 分鐘內有效，只能交換一次個人工作階段；頁面立即移除 fragment，私人案件連結本身不授予讀取權限。休季維護期間也能使用這個指令。個人工作階段為 7 日 HttpOnly、SameSite=Strict cookie，HTTPS 下加上 Secure；不需建立遊戲人物。

`/divination` 標題為「會員問卦區」，僅呈現提問表單、必要公開確認及案件操作，不展示介紹或說明文案。頁面提供感情、工作／學業、財務、人際、生活抉擇、其他六種類別；月份是獨立紀錄欄位，不是問題類別。一次選一類，問題最多 1,000 字。預設私人；公開須另勾選同意公開顯示名稱、問題、結果與本案討論。可見範圍送出後固定。

`/admin/divination` 為獨立解卦後台，使用問卦工作台專用登入工作階段與 owner 權限。主後台提供入口。可篩選案件、儲存草稿、完整預覽、發表結果、討論、結案或重新開啟；草稿對提問者與公開查詢均不可見。卦象由管理員自行起卦並填寫，系統不自動起卦或產生解釋。

公開或私人新案件成立時，機器人在「鯉長問卦」頻道只貼「有人發問」。開啟入口、重複送出同一筆和補充討論都不會新增提醒。案件及提醒一起儲存，解卦工作台可查看送達狀態或重試明確失敗的提醒。送達不明時只依機器人與 Discord 訊息 nonce 核對，無法辨認的訊息留待人工確認。

2026-10-29 新增 Discord `/解卦`（已正式註冊並重啟驗證）：提供解卦工作台入口，可在伺服器內任一允許使用指令的頻道操作，回覆僅本人可見。指令預設要求 Discord「管理伺服器」權限，禁止私訊使用；執行時另由既有 `AccessControlService.isDiscordAdmin` 檢查管理員使用者／角色白名單或管理伺服器權限。僅有自訂白名單而沒有「管理伺服器」權限的管理員，需在 Discord「整合 → 機器人 → 指令 → 解卦」授予該角色／使用者存取權。連結不含後台密碼或登入憑證，工作台仍須通過原本的後台登入與 owner 權限。

指令驗證：`node scripts/test-divination-commands.js`，涵蓋正式路由分派、管理員使用者／角色／Discord 權限、一般玩家拒絕、私訊拒絕、私密回覆、後台連結及權限查詢失敗時不提供入口。

2026-10-29 發布讀回：Discord 指令 `1565183173955162252` 的預設權限為 `32`（管理伺服器）；公開工作台 HTTP 200，未登入的案件管理 API HTTP 401。公告 `1565183162647052433` 送達後僅重啟 `equipmentGAME`；閘道、通道與備份程序的 PID 及重啟次數維持原值。交接監測：直連 103/109 成功、6 次連線失敗；閘道 104/104 HTTP 200，最長 1,275 ms；公開 health 45/45 HTTP 200，最長 1,588 ms。此為本次量測，尚無管理員實際點選指令的使用驗收。程式備份與量測證據：repository 外 `codex-backups/divination-admin-command-2026-10-29T01-58-36-889Z/`。

結果欄位為卦象／本卦、變卦（選填）、動爻（選填）、解釋、建議（選填）。解釋最多 2,500 字，建議最多 800 字；Discord embed 依欄位長度拆分，保留完整內容，不做截斷。結果發表後固定，補充內容透過討論追加。

公開結果以完整訊息發送到指定頻道，並嘗試建立公開討論串，後台後續回覆優先送到該串；討論串建立失敗時保留已送達訊息，後續回覆送原頻道。公開案件頁在結果發表後開放持有連結者閱讀，不提供全站公開列表。

私人結果與後台討論回覆由機器人私訊原提問者；本人亦可登入案件頁閱讀。所有發送禁用自動提及。私訊權限或頻道權限失敗會保留結果，後台可重試。私人內容不會因私訊失敗轉發至公開頻道。

提問者在案件頁補充或追問，管理員從後台回覆；案件最多 100 則討論，單則最多 1,500 字。Discord 訊息提供「查看案件／繼續追問」連結。直接在 Discord 討論串或一般私訊輸入的文字不會自動匯入後台。

## 提問月份、每月額度與明亮介面

提問頁上方顯示「提問月份：2026 年 10 月」等月份標記，每筆問卦保留 `monthlyPeriod`。月份由伺服器以 Asia/Taipei 曆月決定；查看舊問卦時顯示該筆紀錄的月份，後台與紀錄列表亦顯示月份。月份不屬於類別，也不提供指定過去或未來月份。

同一個 Discord 帳號所有六種類別、公開／私人合計每月只能建立一筆問卦，已結案也計入。10 月用過後，11 月 1 日 00:00 才能再次提問；不是間隔 30 天。已問過時頁面提供「查看本月問卦」，仍可閱讀與討論既有案件。

MongoDB `divinationCases` 的 `{ownerId, monthlyPeriod}` 唯一索引 `one_divination_per_owner_month` 套用 `monthlyQuota=true`；所有新案件都由伺服器設定此旗標。插入案件與佔用月額度是同一次原子寫入，不會因同時送出、換裝置、重新登入或程序重啟重複成立。原請求重試仍回傳原案件，不額外佔用當月或下月額度。

舊資料不刪除、不重分類、不回填衝突旗標；額度查詢同時辨識既有 `monthlyPeriod` 與 `createdAt` 所屬的台灣月份，任何既有類別的當月案件都會阻擋新提問。早期同月多筆的歷史紀錄保留。舊版針對 category=monthly 的索引保留在正式資料庫，不再作為目前額度規則。

`GET /api/divination/monthly` 回傳本人當月是否可用、已問案件及距台灣下月的時間。頁面回到前景、重新開啟表單及跨月時重新確認；最終限制由伺服器與 MongoDB 保證，客戶端無法指定月份或略過旗標。

會員提問頁與解卦後台採白色卡片、淡綠背景、綠色按鈕、獨立問題卡與寬鬆輸入欄位；桌面兩欄、手機單欄。保留精簡提問頁，不恢復介紹標語。

驗證：`node scripts/test-divination-monthly.js` 涵蓋六種類別共額度、台灣跨月／跨年、12 路不同請求競爭、公開私人共額度、舊紀錄、結案、換使用者、重試與重啟持久化；`node scripts/test-divination-ui.js` 驗證月份獨立顯示、沒有「當月」類別、已問過時不能新建但仍可開啟既有問卦。

## 資料與送達狀態

- MongoDB `divinationEntries`：一次性入口的 SHA-256 雜湊、提問者、到期／使用時間；expiresAt TTL 索引。
- MongoDB `divinationCases`：原始問題、固定公開範圍、草稿、正式結果、討論、送達收據與 revision。依本人與更新時間、狀態與更新時間建立索引。
- 提問、討論有請求編號防重；草稿與案件修改使用 revision CAS，避免覆蓋另一份更新。
- 發表先持久化結果與 outbox，再原子搶佔送達工作。重複發表、重複點發送不建立第二份結果。Discord 發送使用固定 nonce 與 enforceNonce。
- 狀態分 `pending`、`sending`、`sent`、`failed`、`uncertain`。確定未接受的錯誤可重試；網路逾時或中斷不自動重送。`sending` 不以逾時自動解鎖，以免重啟後重複發送。
- 後台「核對送達」在已記錄的目標頻道最近 100 則訊息中，以機器人身分與案件／送達標記核對並補回收據。查不到時保留待確認狀態，需人工查核；不宣稱 Discord 與 MongoDB 具備跨系統 exactly-once 保證。
- `/api/divination/public/:id` 只回傳已發表公開案件的可見欄位；本人端點檢查 session 所有權；後台端點驗證 owner session。寫入另要求 JSON、自訂 header 與同源 Origin。

## 程式入口與驗證

| 責任 | 入口 |
| --- | --- |
| Discord 命令 | `src/bot/divinationCommand.js`，由 `commands.js` 組裝 |
| 提問、草稿、討論 | `src/services/divination/divinationService.js` |
| Discord outbox | `src/services/divination/discordDelivery.js` |
| Mongo 存取／索引 | `src/adapters/mongo/createDivinationRepository.js` |
| Session／API | `src/api/divinationSession.js`、`src/api/routes/divinationRoutes.js` |
| 獨立頁面 | `src/web/public/divination*`、`src/web/public/admin-divination*` |
| 隔離 API 測試 | `node scripts/test-divination.js` |
| 瀏覽器驗證與截圖 | `node scripts/test-divination-ui.js` |
| 本機預覽 | `node scripts/preview-divination.js`，僅 loopback，隔離 MongoDB 與模擬 Discord |

隔離驗證不讀 `.env`、不使用正式資料庫、不啟動正式 Bot，也不呼叫 start/dev 的釋放埠號 prehook。後續正式發布仍須依主 checkout 的 AGENTS.md 與 SYSTEM_HARDENING.md 準備、發重啟通知、只重啟 equipmentGAME，再確認 `/問卦` 與公開／私人實際送達。Discord 指令以 `npm run discord:register` 註冊；需設定 PUBLIC_BASE_URL 為 HTTPS、JWT_SECRET，以及機器人發訊息、建立公開討論串與串內發言權限。此版沒有改動遊戲 SPA。


## 2026-10-16 正式發布驗證

- 使用 `npm run pm2:restart`，重啟前公告 `1560540289372921917` 已成功送至 `1498608950671839263` 並讀回確認；只重啟 equipmentGAME（新 PID 10452）。equipmentGateway、cloudflared、equipmentDBBackup 的 PID 與重啟次數未變。
- `/問卦` 已註冊至原 guild，命令 ID `1560540304568754248`，註冊後讀回成功，其餘既有命令保留。handler 在建立入口之前檢查頻道及 guild，其他頻道不建立登入憑證。
- 正式 `/divination`、`/admin/divination` 及四份共用／頁面 JS、CSS 全部 HTTP 200，回傳位元組與本機檔案一致。提問頁顯示「會員問卦區」。
- 正式後台匿名 API 401、管理員認證 API 200；無效入口 401；隔離驗證身分的一次性入口交換 200、本人空清單 200、重用入口 401，cookie 確認具備 Secure、HttpOnly、SameSite=Strict。此驗證只建立短效登入憑證，沒有建立問卦案件或發送公開／私人測試結果。
- 正式新集合與索引已讀回；既有 `/api/viewer/snapshot` 200。本機 MongoDB 隔離測試及瀏覽器桌面／手機完整操作驗證通過；真人 `/問卦` 與實際解卦送達留待首次使用，不以模擬 Discord 測試宣稱真人驗收。
- 交接測量每個端點 80 次：直連後端 79 次 200、1 次連線失敗（最高測得 124 ms）；入口代理 80/80 HTTP 200、最長 1,246 ms；公開 health 80/80 HTTP 200、最長 1,316 ms。不保證戰鬥記憶體或所有請求無縫保留。
- 主目錄敏感檔與語法檢查通過，文件一致性通過。完整 `npm run check` 仍受本次修改前既有的 `src/shared/combatLoop.js` 6,281 行／基準 6,280 行阻擋；該檔未修改。問卦工作目錄的功能測試與檢查已通過。
- 發布前核對最近已驗證備份 `auto-2026-10-16T01-46-36-801Z`：195 個檔案、2,955,841,836 bytes 的大小及 SHA-256 全數符合 manifest，97 份 metadata 重新解析成功；這是備份完整性核對，不是還原演練。

本機發布證據：`/Users/riuchen/Documents/codex-backups/divination-release-20261016T062709Z`，包含原始共用檔備份、來源 SHA-256、命令註冊、正式 API 與交接測量記錄。


## 2026-10-16 當月限制與明亮版正式發布

- 新增「當月」與每 Discord 帳號／台灣曆月唯一索引；正式索引的 unique、ownerId／monthlyPeriod 及 category=monthly 條件已讀回核對。
- 正式類別 API 包含「當月」，匿名額度 API 401，具名短效登入後回傳本月 2026-10、可用狀態及跨月更新時間；客戶端指定 2026-11 被忽略。沒有建立驗證用問卦案件。
- 提問頁與後台 HTML、共用 JS、CSS 及頁面 JS 正式回傳 200，位元組與發布檔一致；兩頁已更新為明亮版。隔離 12 路併發、跨月、跨年、重試與重啟額度測試，以及桌面／手機操作測試全部通過。
- 重啟通知 1560543170494726187 已送達並讀回；只重啟 equipmentGAME（PID 17194），入口代理、通道與備份程序 PID／重啟次數均未變。
- 本次交接每個端點 80 次：直連後端 1 次連線失敗，最長 206 ms；入口代理 80/80 200、最長 1,881 ms；公開 health 80/80 200、最長 1,318 ms。
- 本次發布前另備份問卦兩集合，BSON 逐筆解析與 metadata 解析通過；問卦案件 0 筆、短效入口 2 筆，沒有清除正式資料。
- 月份與明亮版的獨立工作目錄 `npm run check` 通過；主目錄原有 combatLoop.js 行數超限仍保留。發布證據：`/Users/riuchen/Documents/codex-backups/divination-monthly-2026-10-16T06-40-23-394Z`。


## 2026-10-16 提問月份欄位與全類別每月一次正式修正

- 「當月」已從類別移除，正式類別 API 僅有原本六項。提問頁上方獨立月份欄、每筆紀錄與後台均顯示該筆提問月份。所有類別與公開／私人合計每帳號每台灣曆月一筆，跨月才可新增。
- 正式 `one_divination_per_owner_month` unique 索引已讀回確認，所有新案件由伺服器設定 monthlyQuota=true；先前分類專用索引保留，沒有刪除正式資料或既有索引。正式畫面與 JS／CSS 位元組一致，月份 API 回傳 2026-10；驗證未建立假問卦案件。
- 六類別的 12 路競爭、公開私人共額度、舊資料不刪除且計入額度、結案、跨月／跨年、重試及重啟持久化測試全部通過；瀏覽器確認月份獨立顯示、無「當月」類別、已提問後只能開啟既有紀錄。工作目錄 npm run check 通過。
- 公告 1560546159754219631 成功送達並讀回；僅重啟 equipmentGAME（PID 23850），其他三個程序維持原 PID 及重啟次數。本次直連、代理與公開 health 各 80/80 HTTP 200，最長分別 270／330／2,007 ms；這是本次量測，不承諾所有戰鬥記憶體無縫保留。
- 發布前備份兩個問卦集合，0 筆案件與 5 筆短效入口已解析 BSON／metadata 驗證。證據：`/Users/riuchen/Documents/codex-backups/divination-month-record-2026-10-16T06-51-23-331Z`。

## 2026-12-02 休季指令與匿名提問提醒

正式 Discord 已讀回 `/問卦`，機器人具有「鯉長問卦」的檢視與發言權限。休季生效時，以測試身分走指令處理器取得一次性入口，瀏覽器在正式站完成交換、顯示表單並讀到 2026-12 額度。未建立正式測試案件。一般會員互動分派、兩種可見範圍的匿名提醒、併發防重、失敗重試與結果送達均在隔離環境驗證。

重啟通知訊息 `1577560727718338612` 送達後只重啟 equipmentGAME。本機閘道 212/212 次 HTTP 200，最長 1,229 ms，直連 runtime 218 次有 6 次連線失敗。交接時的外網探針因本機 Python 憑證驗證失敗而無有效 HTTP 樣本；上線後另以 Node 與 curl 確認公開 health 200。文件一致性與語法檢查通過；全庫行數檢查仍有兩個既有超限檔案。
