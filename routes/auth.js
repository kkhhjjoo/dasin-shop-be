const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

// 로그인 (일반 이메일/비밀번호)
router.post('/login', authController.login);

// 소셜 로그인 진입점
// router.get('/auth/kakao', authController.kakaoRedirect);
// router.get('/auth/naver', authController.naverRedirect);
// router.get('/auth/apple', authController.appleRedirect);

module.exports = router;
