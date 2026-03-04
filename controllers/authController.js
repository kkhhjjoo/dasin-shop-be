const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_jwt_secret_change_me';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

// POST /api/login
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !String(email).trim() || !password) {
      return res.status(400).json({ error: '이메일과 비밀번호를 모두 입력해 주세요.' });
    }

    const user = await User.findOne({ email: String(email).trim() });
    if (!user) {
      return res.status(401).json({ error: '이메일 또는 비밀번호가 올바르지 않습니다.' });
    }

    const ok = await bcrypt.compare(String(password), user.password);
    if (!ok) {
      return res.status(401).json({ error: '이메일 또는 비밀번호가 올바르지 않습니다.' });
    }

    const obj = user.toObject();
    delete obj.password;

    const token = jwt.sign(
      {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        user_type: user.user_type,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    res.json({ user: obj, token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Kakao OAuth 진입
exports.kakaoRedirect = (req, res) => {
  const clientId = process.env.KAKAO_CLIENT_ID;
  const redirectUri = process.env.KAKAO_REDIRECT_URI;
  if (!clientId || !redirectUri) {
    return res.status(500).json({ error: 'Kakao OAuth 설정이 필요합니다.' });
  }
  const kakaoAuthUrl =
    'https://kauth.kakao.com/oauth/authorize' +
    `?response_type=code&client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    '&scope=profile_nickname,account_email';

  res.redirect(kakaoAuthUrl);
};

// Naver OAuth 진입
exports.naverRedirect = (req, res) => {
  const clientId = process.env.NAVER_CLIENT_ID;
  const redirectUri = process.env.NAVER_REDIRECT_URI;
  if (!clientId || !redirectUri) {
    return res.status(500).json({ error: 'Naver OAuth 설정이 필요합니다.' });
  }
  const state = Math.random().toString(36).slice(2);
  const naverAuthUrl =
    'https://nid.naver.com/oauth2.0/authorize' +
    `?response_type=code&client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&state=${encodeURIComponent(state)}`;

  res.redirect(naverAuthUrl);
};

// Apple OAuth 진입 (간단 위임용)
exports.appleRedirect = (req, res) => {
  const appleAuthUrl = process.env.APPLE_AUTH_URL;
  if (!appleAuthUrl) {
    return res.status(500).json({ error: 'Apple OAuth 설정이 필요합니다.' });
  }
  res.redirect(appleAuthUrl);
};

