const { randomUUID } = require("crypto");
const { createPlayer } = require("../../domain/player/createPlayer");
const { createGameProgress } = require("../../domain/progress/createGameProgress");
const { createWallet } = require("../../domain/wallet/createWallet");

class PlayerService {
  constructor(playerRepository, walletRepository, progressRepository) {
    this.playerRepository = playerRepository;
    this.walletRepository = walletRepository;
    this.progressRepository = progressRepository;
  }

  async ensurePlayer(discordId, displayName, { existingProgress = null } = {}) {
    let [player, wallet, progress] = await Promise.all([
      this.playerRepository.findByDiscordId(discordId),
      this.walletRepository.findByPlayerId(discordId),
      existingProgress?.playerId === discordId ? existingProgress : this.progressRepository.findByPlayerId(discordId),
    ]);

    const saves = [];
    // 傳入的 displayName 是不是「純數字 Discord ID / 等於 ID」的無效名(網頁登入常只帶 ID)。
    // 這種名字不得覆蓋掉已存在的真實暱稱，否則會把排行榜等處的真名一直降級回數字。
    const incomingIsIdLike = !displayName || String(displayName) === String(discordId) || /^\d{15,}$/.test(String(displayName));
    if (!player) {
      player = createPlayer(discordId, displayName);
      // Only the insert winner can enroll this account. An orphaned wallet/progress is an existing player.
      if (!wallet && !progress) player.pendingFirstAdventure = randomUUID();
      player = await this.playerRepository.createIfAbsent(player);
    }
    if (player.guestImport && !player.guestImportComplete || player.status === "disabled" && discordId.startsWith("guest_")) {
      throw new (require("../../shared/errors").AppError)("GUEST_IMPORT_PENDING", "訪客角色正在綁定，請稍後再試。", 503);
    }
    if (displayName && player.displayName !== displayName) {
      // 現有名已是真名、而傳入的是 ID-like → 保留現有真名(防降級)；其餘情況照常更新。
      const currentIsIdLike = !player.displayName || String(player.displayName) === String(discordId) || /^\d{15,}$/.test(String(player.displayName));
      if (!(incomingIsIdLike && !currentIsIdLike)) {
        player.displayName = displayName;
        player.name = displayName;
        saves.push(this.playerRepository.save(player));
      }
    }
    if (!wallet) {
      wallet = createWallet(discordId);
      saves.push(this.walletRepository.createIfAbsent(wallet).then(stored => { wallet = stored; }));
    }
    if (!progress) {
      const initial = createGameProgress(discordId, { firstAdventureSwordUuid: player.pendingFirstAdventure });
      saves.push(this.progressRepository.createIfAbsent(initial).then(stored => { progress = stored; }));
    }
    if (saves.length > 0) await Promise.all(saves);

    if (player.pendingFirstAdventure) {
      await this.playerRepository.finishFirstAdventureEnrollment(discordId, player.pendingFirstAdventure);
      delete player.pendingFirstAdventure;
    }
    return { player, wallet, progress };
  }

  async getProfile(discordId, displayName) {
    const { player, wallet, progress } = await this.ensurePlayer(discordId, displayName);
    return { player, wallet, progress };
  }
}

module.exports = {
  PlayerService
};
