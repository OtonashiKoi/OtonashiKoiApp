# 遊戲網頁流量與 AI 導流

> 狀態：現行追蹤實作說明；2026-10-13。是否發布及是否收到資料須另查正式資源與 GA4。

網站串流：`https://otonashikoi.org`，GA4 評估 ID：`G-02TQ12YMKS`。使用免費標準版，未設定廣告、Analytics 360 或 BigQuery 匯出。

前端來源為 `equipmentGAME-app/public/geo-analytics-v2.js`，由 `index.html` 載入。只在正式網域執行，送出允許清單內的頁面瀏覽；SPA 的 pushState、replaceState 與返回操作以路徑去重。OAuth callback、未知路徑、query 和 hash 不送出。來源網址只保留 origin；不傳送玩家 ID、角色名、聊天內容、登入 token 或 OAuth code。Google Signals、廣告個人化與加強型自動評估已停用。GA4 本身仍使用分析 cookie 與匿名瀏覽器識別碼。

可辨識的 ChatGPT、Perplexity、Gemini、Claude、Copilot、You 與 Poe 來源送出 `ai_referral` 事件，包含 `ai_platform` 和 `attribution_method`。可辨識的 `utm_source` 優先於 referrer，使用 referral 媒介；其他 UTM 不轉送。來源識別依精確網域或其子網域，不以任意字串包含判斷。

GA4 已建立事件範圍的「AI 平台」自訂維度（`ai_platform`）及「遊戲關鍵點」自訂維度（`key_point`）。

[GEO｜AI 平台人數與關鍵行為](https://analytics.google.com/analytics/web/#/analysis/a411742640p558663244/edit/yJ2s4cThTd6qJ7QvUEPMCA) 已儲存，日期採動態「本月」，含三個分頁：

- 「AI 平台帶來多少人」：列＝AI 平台；值＝總人數、事件計數；只含 `ai_referral` 事件。總人數是辨識到 AI 入口事件的瀏覽器使用者數，事件計數是入口事件次數。
- 「所有訪客｜關鍵點人數與次數」：列＝遊戲關鍵點；值＝總人數、事件計數；只含固定操作事件，顯示 25 列。
- 「AI 平台 × 遊戲關鍵點」：列＝遊戲關鍵點、欄＝AI 平台；值＝總人數、事件計數；只含七個可辨識 AI 平台與固定操作事件，顯示 25 列、10 欄群組。

操作事件篩選為 `^(login_click|donate_.*|diamond_.*|checkin_.*|quest_claim_.*)$`。AI 平台篩選為 `^(chatgpt|gemini|perplexity|claude|copilot|you|poe)$`。GA4 的總人數不是經實名去重的人頭數；同人不同裝置可能分開計數，各關鍵點的人數不可直接相加。新自訂維度可能需 24–48 小時處理，空白不代表已確認零流量。

## 遊戲網頁操作

`src/lib/analytics.ts` 僅接受固定事件名稱，透過 `otonashi:analytics` 事件交給追蹤 script。每筆事件帶固定中文 `key_point` 標籤和 `ai_platform`；不帶商品名稱／ID、斗內碼、金額、數量或玩家資料。AI 平台暫存在 sessionStorage，持續操作更新時效，30 分鐘無活動後過期；新的非 AI 外部來源不沿用舊 AI 標籤。無可辨識 AI 的訪客標為 `non_ai`。此標籤是本站的操作歸因，與 GA4 自己的工作階段來源定義不完全相同。

| 事件 | 判定 |
| --- | --- |
| `login_click` | 點 Discord 登入 |
| `donate_open` | 點綠界抖內外連 |
| `donate_code_copy` | 斗內碼複製成功 |
| `donate_stream_open` | 點直播抖內外連 |
| `diamond_help_open` | 點鑽石取得說明 |
| `checkin_help_open` | 開啟打卡教學 |
| `checkin_command_copy` | 打卡指令複製成功 |
| `checkin_youtube_open` / `checkin_twitch_open` | 點打卡教學中的直播外連 |
| `quest_claim_click` / `quest_claim_success` | 送出領獎請求／API 成功回應；一鍵領獎按逐筆請求計數 |
| `diamond_purchase_open` | 開啟鑽石商品購買確認 |
| `diamond_purchase_click` | 確認購買並送出請求 |
| `diamond_purchase_success` | 購買 API 成功回應 |
| `diamond_purchase_failed` | 購買請求失敗；包含網路錯誤與拒絕，不能推定伺服器絕未成交 |

依使用者最後決定，僅記錄遊戲網頁操作及其 API 回應，不串接直播聊天室打卡完成或綠界／SuperChat 付款完成。商城鑽石購買的事件次數是成功回應次數，不是商品總件數；取消不算成功。玩家關閉網頁、封鎖 Analytics 或回應遺失時，GA4 計數可能低於正式交易資料；交易資料仍是付款及庫存結算的權威來源。

GA4「報表 → 流量開發 → 流量開發」查看「工作階段來源／媒介」，辨識 AI 來源；事件報表查看 `ai_referral`。這只衡量帶有來源資訊的實際訪客，不能推算 AI 提及次數、排名、提示詞或未點擊曝光。缺少 referrer／UTM 的來源無法可靠識別；安裝前資料不能補回。正常報表需要處理時間，即時報表供安裝驗證。

首次發布以目前 `.app-current` 為底，只增加追蹤 script 與 index 引用，不發布其他未提交的 UI 改動。完整來源建置另保留供驗證；發布來源 metadata 記錄 base release、追蹤檔 hash 與 overlay 方式，沿用原子發布／回復流程。

2026-10-13 正式驗收：發布 `2026-10-13T08-26-30-234Z-974211d2`，本機入口及公開 `/health` 均 200，index、追蹤 JS、主 JS／CSS 的公開雜湊與發布檔相符。GA4 資源 `558663244` 的即時總覽顯示 1 位活躍使用者、`page_view` 1 次及頁面標題「音無樂園 /」；該訪問為安裝驗證，不代表自然 AI 導流成果。AI 來源識別、偽造網域排除、URL 去敏、路徑去重、OAuth callback 與本機排除測試通過；來源完整建置及 `check:docs` 通過。

關鍵點追蹤發布 `2026-10-13T09-02-40-127Z-dfbddacc`：本機與公開 health 200，index、v2 追蹤 JS、主 JS／CSS 雜湊相符；正式瀏覽器確認載入 v2 及正確 GA4 代碼。15 事件白名單、AI 歸因延續／過期、外部來源重設與 OAuth 排除測試通過；使用真正前端購買 handler 搭配隔離 mock API，確認等待回應期間僅點擊事件、成功回應才發成功事件、失敗不發成功、金幣商品不發鑽石購買事件，數量參數保持原值。未消耗正式玩家鑽石或進行真實付款測試。三個報表分頁重新載入後設定保留；目前探索仍無已處理的操作資料，未宣稱已有自然 AI 轉換成果。
