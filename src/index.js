require("dotenv").config();

// 啟動安全檢查:正式環境若關鍵密鑰仍是弱預設值就中止(防止用公開預設密鑰上線)
require("./config").assertSecureConfig();

async function maybeStartDevMirror() {
  if (process.env.DEV_MIRROR !== "1") return;
  const { startDevMirror } = require("./dev/devMirror");
  const localUri = await startDevMirror({
    sourceUri: process.env.MONGODB_URI,
    dbName: process.env.MONGODB_DB_NAME || "equipmentGame",
    port: Number(process.env.DEV_MIRROR_PORT) || 27018
  });
  // 改寫 env，後面 require 的模組都會用 local URI
  process.env.MONGODB_URI = localUri;
}

async function bootstrap() {
  const bootStarted = performance.now();
  await maybeStartDevMirror();

  // Acquire exclusive ownership before importing runtimeContext or starting timers.
  const { getMongoDb } = require("./adapters/mongo/createMongoClient");
  const { acquireRuntimeLease } = require("./services/runtime/runtimeLease");
  const leaseDb = await getMongoDb();
  const leaseWaitUntil = Date.now() + 70000;
  let runtimeLease;
  while (!runtimeLease) {
    try { runtimeLease = await acquireRuntimeLease(leaseDb); }
    catch (error) {
      if (!error.message.includes("GAME_RUNTIME_ALREADY_RUNNING") || Date.now() >= leaseWaitUntil) throw error;
      console.warn("[RuntimeLease] waiting for previous runtime ownership to expire...");
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
  require("./services/runtime/runtimeOwnership").setRuntimeOwnership(runtimeLease);
  const recoveredCurrency = await require("./adapters/mongo/currencySettlementRuntime").recoverPending();
  console.log(`[CurrencySettlement] recovered ${recoveredCurrency} pending operation(s)`);

  // 注意：以下 require 必須在 maybeStartDevMirror 之後，因為 config 會讀 process.env.MONGODB_URI
  const { installRestartAudit, markBootstrapFailure } = require("./shared/restartAudit");
  const { registerCommands } = require("./bot/registerCommands");
  const { createBotClient, loginBot } = require("./bot/client");
  const { createApiServer } = require("./api/server");
  const { serviceContext } = require("./bot/runtimeContext");
  const config = require("./config");

  installRestartAudit();
  // Resume only interrupted, season-bound pass orders after acquiring the runtime lease.
  await serviceContext.shopService.recoverGiftGold().catch(error => {
    console.error("[ChristmasGiftRecovery]", error.message);
    serviceContext.shopService.scheduleGiftGoldRecovery();
  });
  await serviceContext.passService.recoverPending().catch(error => console.error("[PassRecovery]", error.message));

  await require("./services/collection/cardDexClaims").recoverCardDexClaims(serviceContext)
    .catch(error => console.error("[CardDexRecovery]", error.message));

  try {
    await serviceContext.effectDefinitionService.syncDefaults();
    try {
      const questService = serviceContext.questService || serviceContext.weeklyQuestService;
      const seedResult = await questService.ensureDefaultSeeds();
      if (seedResult?.createdCount) {
        console.log(`[Quest] seeded default quests: +${seedResult.createdCount}`);
      }
    } catch (e) {
      console.warn("[Quest] seed defaults skipped:", e.message);
    }

    const apiOnly = process.env.API_ONLY === "1";

    const client = createBotClient();
    if (apiOnly) console.warn("[BOOT] API_ONLY=1 → Discord login and registration skipped");
    let shuttingDown = false;
    let discordRetry;
    const startDiscord = async () => {
      if (apiOnly || shuttingDown) return;
      try {
        await registerCommands();
        if (!shuttingDown) await loginBot(client);
      } catch (error) {
        console.error("[Discord] startup failed; web remains available:", error.message);
        if (!shuttingDown) discordRetry = setTimeout(startDiscord, 30000);
      }
    };

    // 輕量記憶體監控:每 5 分鐘印 RSS / heap,方便觀察是否有洩漏(配合 PM2 max_memory_restart 防 OOM)
    const _memTimer = setInterval(() => {
      try {
        const m = process.memoryUsage();
        const mb = (n) => Math.round(n / 1048576);
        console.log(`[Mem] rss=${mb(m.rss)}MB heapUsed=${mb(m.heapUsed)}/${mb(m.heapTotal)}MB ext=${mb(m.external)}MB`);
      } catch (_) { /* noop */ }
    }, 5 * 60 * 1000);
    _memTimer.unref?.();

    // 全服 Buff 快取初始化（直播連動事件）：載入生效中的 buff 到記憶體
    try {
      await require("./services/stream/globalBuffService").init();
      // 重啟自癒：清掉殘留的觀看熱度 session buff。它只該在直播當下存在，重啟後沒有直播上下文，
      // 殘留會卡在最高階（不降階＋每輪續命→永不過期，且擋掉之後「達標開啟加成」的廣播）。
      // 清掉後 evaluate() 會依當下實際人數重新觸發，isNew=true 廣播正常。
      await require("./services/stream/globalBuffService").clearViewerSession();
      await require("./services/stream/streamEventConfig").syncRuntimeConfig(); // 注入短期 buff 上限
      // SC 門檻可能經營運調整；目前累積未達現行門檻時，精準收回該階永久加成。
      await require("./services/stream/scBarService").reconcileCurrentMilestones();
      // 會員里程碑檢查：每 3 分鐘看會員數有無創新高 → 短期慶祝 / 賽季永久里程碑
      const memberEvents = require("./services/stream/memberEventsService");
      memberEvents.check(serviceContext).catch(() => {});
      const _memberTimer = setInterval(() => { memberEvents.check(serviceContext).catch(() => {}); }, 3 * 60 * 1000);
      _memberTimer.unref?.();
    } catch (e) {
      console.warn("[GlobalBuff] init 失敗（不影響啟動）：", e?.message || e);
    }

    // 附魔設定快取初始化（發裝時骰附魔用）
    try {
      await require("./services/enchant/enchantService").init();
    } catch (e) {
      console.warn("[Enchant] init 失敗（不影響啟動）：", e?.message || e);
    }

    let memoryDiagnostics;
    try {
      memoryDiagnostics = require("./services/runtime/memoryDiagnostics").startMemoryDiagnostics({
        engine: require("./services/realtime/normalLiveCombat").normalLiveCombat,
        bus: require("./services/realtime/playerEventBus").playerEventBus
      });
    } catch (error) { console.warn("[MemoryTrace] startup failed:", error.message); }
    await require("./services/realtime/normalLiveCombat").normalLiveCombat.ready(serviceContext);
    const app = createApiServer(client);

    // OBS 網頁模式也需要留言來源；不要依賴 Discord ready 或執行遊戲留言指令。
    if (apiOnly) {
      const { startFetcher, startViewerPoller } = require("./bot/commentFetcher");
      const { broadcastComment } = require("./services/chat/chatOverlayHub");
      const viewerService = require("./services/stream/viewerService");
      const updateViewer = (info) => {
        try { Promise.resolve(viewerService.update(info)).catch(() => {}); } catch (_) {}
      };
      startFetcher((comment) => {
        try { broadcastComment(comment); } catch (_) {}
      }, updateViewer);
      startViewerPoller(updateViewer, 20_000);
      console.log("[OBS] API_ONLY mode: chat relay and viewer polling started; Discord game gateway disabled.");
    }

    const server = app.listen(config.api.port, () => {
      console.log(`[API] listening on port ${config.api.port}${apiOnly ? " (API_ONLY mode)" : ""}`);
      console.log(`[Admin] http://localhost:${config.api.port}/admin`);
      console.log(`[BootTiming] API ready in ${Math.round(performance.now() - bootStarted)}ms`);
      require("./api/runtimeGatewayControl").notifyGateway("resume").catch(error => console.error("[RuntimeGateway] resume:", error.message));
      startDiscord();
    });

    // PM2 restart 時先停收新請求，讓已進入結算的戰鬥把 HTTP 回應送完。
    // restartAudit 會保留 18 秒保險上限，避免壞連線讓程序永遠關不掉。
    const shutdown = async (signal) => {
      if (shuttingDown) return;
      shuttingDown = true;
      memoryDiagnostics?.sample("shutdown-signal");
      clearTimeout(discordRetry);
      await require("./api/runtimeGatewayControl").notifyGateway("pause").catch(error => console.error("[RuntimeGateway] pause:", error.message));
      const getActiveWrites = () => Math.max(0, Number(app.locals.getActiveWriteRequestCount?.()) || 0);
      console.log(`[Shutdown] ${signal}: draining ${getActiveWrites()} active write request(s)...`);
      server.close((error) => {
        if (error) console.error("[Shutdown] HTTP close failed:", error);
        else console.log("[Shutdown] active HTTP requests drained.");
        try { client.destroy(); } catch (_) { /* noop */ }
        process.exit(error ? 1 : 0);
      });
      server.closeIdleConnections?.();

      // server.close 會等待 SSE/OBS 長連線；資料寫入排空後主動切掉這些唯讀連線，
      // 瀏覽器會自動重連，不必讓 PM2 每次都等到 kill_timeout。
      let connectionsClosed = false;
      const closeRemainingConnections = () => {
        if (connectionsClosed) return;
        connectionsClosed = true;
        app.off("write-requests-drained", closeRemainingConnections);
        server.closeAllConnections?.();
      };
      app.once("write-requests-drained", closeRemainingConnections);
      if (getActiveWrites() === 0) closeRemainingConnections();
    };
    process.once("SIGINT", () => shutdown("SIGINT"));
    process.once("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    markBootstrapFailure(error);
    throw error;
  }
}

bootstrap().catch((error) => {
  console.error("Fatal bootstrap error", error);
  process.exit(1);
});
