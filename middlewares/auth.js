const jwt = require('jsonwebtoken');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_jwt_secret_change_me';

// Bearer 토큰을 검증하고 req.user에 유저 정보를 넣어주는 미들웨어
async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    let token = null;

    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    } else if (req.query && req.query.token) {
      token = String(req.query.token);
    } else if (req.body && req.body.token) {
      token = String(req.body.token);
    }

    if (!token) {
      return res.status(401).json({ error: '인증이 필요한 요청입니다. 로그인 후 다시 시도해 주세요.' });
    }

    let payload;
    try {
      payload = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ error: '유효하지 않은 토큰입니다.' });
    }

    const user = await User.findById(payload.id).select('-password').lean();
    if (!user) {
      return res.status(401).json({ error: '유저 정보를 찾을 수 없습니다.' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

module.exports = authMiddleware;

