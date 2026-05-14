const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_jwt_secret_change_me';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

// refresh token은 별도 시크릿/만료시간을 둘 수 있다.
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || JWT_SECRET;
const REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '30d';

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

    const payload = {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      user_type: user.user_type,
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
    const refreshToken = jwt.sign(payload, REFRESH_SECRET, { expiresIn: REFRESH_EXPIRES_IN });

    res.json({ user: obj, token, refreshToken });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// POST /api/refresh - refreshToken으로 access token 재발급
exports.refresh = async (req, res) => {
  try {
    const { refreshToken } = req.body || {};
    if (!refreshToken || !String(refreshToken).trim()) {
      return res.status(400).json({ error: 'refreshToken이 필요합니다.' });
    }

    let payload;
    try {
      payload = jwt.verify(String(refreshToken), REFRESH_SECRET);
    } catch (err) {
      return res.status(401).json({ error: '유효하지 않은 refreshToken 입니다.' });
    }

    const user = await User.findById(payload.id);
    if (!user) {
      return res.status(404).json({ error: '유저를 찾을 수 없습니다.' });
    }

    const newPayload = {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      user_type: user.user_type,
    };

    const token = jwt.sign(newPayload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
    const newRefreshToken = jwt.sign(newPayload, REFRESH_SECRET, { expiresIn: REFRESH_EXPIRES_IN });

    res.json({ token, refreshToken: newRefreshToken });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// GET /api/me - 토큰으로 현재 유저 정보 조회
exports.getMe = async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    let token = null;

    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    } else if (req.query.token) {
      token = String(req.query.token);
    } else if (req.body && req.body.token) {
      token = String(req.body.token);
    }

    if (!token) {
      return res.status(401).json({ error: '인증 토큰이 필요합니다.' });
    }

    let payload;
    try {
      payload = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ error: '유효하지 않은 토큰입니다.' });
    }

    const user = await User.findById(payload.id).select('-password').lean();
    if (!user) {
      return res.status(404).json({ error: '유저를 찾을 수 없습니다.' });
    }

    res.json(user);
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

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

function redirectWithToken(res, token, error = null) {
  const url = new URL(FRONTEND_URL);
  url.pathname = '/';
  if (token) url.searchParams.set('token', token);
  if (error) url.searchParams.set('login_error', error);
  res.redirect(url.toString());
}

// Kakao OAuth 콜백 (코드 → 토큰 → 유저 정보 → 우리 JWT 발급)
exports.kakaoCallback = async (req, res) => {
  const { code } = req.query;
  const clientId = process.env.KAKAO_CLIENT_ID;
  const redirectUri = process.env.KAKAO_REDIRECT_URI;
  const clientSecret = process.env.KAKAO_CLIENT_SECRET;
  if (!code || !clientId || !redirectUri) {
    return redirectWithToken(res, null, 'kakao_config');
  }
  try {
    const tokenRes = await fetch('https://kauth.kakao.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        redirect_uri: redirectUri,
        code: String(code),
        ...(clientSecret && { client_secret: clientSecret }),
      }),
    });
    const tokenData = await tokenRes.json();
    if (tokenData.error) {
      return redirectWithToken(res, null, 'kakao_token');
    }
    const meRes = await fetch('https://kapi.kakao.com/v2/user/me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const me = await meRes.json();
    const kakaoId = me.id;
    const email = me.kakao_account?.email || `kakao_${kakaoId}@kakao.local`;
    const name = me.kakao_account?.profile?.nickname || me.properties?.nickname || '카카오사용자';
    let user = await User.findOne({ email });
    if (!user) {
      const hashed = await bcrypt.hash(String(kakaoId + Date.now()), 10);
      user = await User.create({
        email,
        nickname: name,
        name,
        password: hashed,
        user_type: 'customer',
      });
    }
    const token = jwt.sign(
      { id: user._id.toString(), email: user.email, name: user.name, user_type: user.user_type },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );
    redirectWithToken(res, token);
  } catch (err) {
    redirectWithToken(res, null, 'kakao_error');
  }
};

// Naver OAuth 콜백
exports.naverCallback = async (req, res) => {
  const { code, state } = req.query;
  const clientId = process.env.NAVER_CLIENT_ID;
  const clientSecret = process.env.NAVER_CLIENT_SECRET;
  const redirectUri = process.env.NAVER_REDIRECT_URI;
  if (!code || !clientId || !clientSecret || !redirectUri) {
    return redirectWithToken(res, null, 'naver_config');
  }
  try {
    const tokenRes = await fetch('https://nid.naver.com/oauth2.0/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        state: state || '',
        code: String(code),
      }),
    });
    const tokenData = await tokenRes.json();
    if (tokenData.error) {
      return redirectWithToken(res, null, 'naver_token');
    }
    const meRes = await fetch('https://openapi.naver.com/v1/nid/me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const me = await meRes.json();
    if (me.resultcode !== '00') {
      return redirectWithToken(res, null, 'naver_user');
    }
    const nid = me.response?.id;
    const email = me.response?.email || `naver_${nid}@naver.local`;
    const name = me.response?.name || me.response?.nickname || '네이버사용자';
    let user = await User.findOne({ email });
    if (!user) {
      const hashed = await bcrypt.hash(String(nid + Date.now()), 10);
      user = await User.create({
        email,
        nickname: name,
        name,
        password: hashed,
        user_type: 'customer',
      });
    }
    const token = jwt.sign(
      { id: user._id.toString(), email: user.email, name: user.name, user_type: user.user_type },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );
    redirectWithToken(res, token);
  } catch (err) {
    redirectWithToken(res, null, 'naver_error');
  }
};

// Apple OAuth 진입 (간단 위임용)
exports.appleRedirect = (req, res) => {
  const appleAuthUrl = process.env.APPLE_AUTH_URL;
  if (!appleAuthUrl) {
    return res.status(500).json({ error: 'Apple OAuth 설정이 필요합니다.' });
  }
  res.redirect(appleAuthUrl);
};

