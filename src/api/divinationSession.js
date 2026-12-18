const jwt = require('jsonwebtoken');
const config = require('../config');
const { AppError } = require('../shared/errors');
const COOKIE = 'otonashi_divination';
function secret() {
  const value = process.env.JWT_SECRET || config.streamAuth?.stateSecret;
  if (!value) throw new AppError('AUTH_UNAVAILABLE', '問卦登入尚未設定完成。', 503);
  return value;
}
function readOwner(req) {
  try {
    const raw = String(req.headers.cookie || '').split(';').map((p) => p.trim()).find((p) => p.startsWith(`${COOKIE}=`));
    if (!raw) return null;
    const payload = jwt.verify(decodeURIComponent(raw.slice(COOKIE.length + 1)), secret(), { algorithms: ['HS256'], audience: 'divination' });
    return payload.purpose === 'divination' ? { id: payload.sub, name: payload.name } : null;
  } catch (_) { return null; }
}
function sessionCookie(owner, req) {
  const token = jwt.sign({ name: owner.name, purpose: 'divination' }, secret(), {
    subject: owner.id, audience: 'divination', algorithm: 'HS256', expiresIn: '7d'
  });
  const secure = req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/api/divination; HttpOnly; SameSite=Strict; Max-Age=604800${secure ? '; Secure' : ''}`;
}
function requireOwner(req, _res, next) {
  req.divinationOwner = readOwner(req);
  if (!req.divinationOwner) return next(new AppError('DIVINATION_LOGIN', '請回 Discord 使用 /問卦，取得你的專屬入口。', 401));
  next();
}
function protectMutation(req, _res, next) {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    if (req.get('X-Divination-Request') !== '1' || !req.is('application/json')) {
      return next(new AppError('DIVINATION_ORIGIN', '請從問卦頁面操作。', 403));
    }
    const origin = req.get('Origin');
    const expected = config.api.publicBaseUrl ? new URL(config.api.publicBaseUrl).origin : `${req.protocol}://${req.get('host')}`;
    if (origin && origin !== expected) return next(new AppError('DIVINATION_ORIGIN', '請從本站問卦頁面操作。', 403));
  }
  next();
}
module.exports = { readOwner, sessionCookie, requireOwner, protectMutation };
