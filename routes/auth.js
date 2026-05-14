const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

// 로그인 (일반 이메일/비밀번호)
router.post('/login', authController.login);

// refreshToken으로 access token 재발급
router.post('/refresh', authController.refresh);

// 토큰 기반 현재 유저 정보 조회
router.get('/me', authController.getMe);

// 소셜 로그인 진입점 (카카오/네이버 개발자 콘솔에서 Redirect URI 등록 필요)
router.get('/auth/kakao', authController.kakaoRedirect);
router.get('/auth/naver', authController.naverRedirect);
router.get('/auth/kakao/callback', authController.kakaoCallback);
router.get('/auth/naver/callback', authController.naverCallback);
// router.get('/auth/apple', authController.appleRedirect);

module.exports = router;
