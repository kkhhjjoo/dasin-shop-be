const express = require('express');
const router = express.Router();

const productsRouter = require('./products');
const dasinRouter = require('./dasin');
const usersRouter = require('./users');
const authRouter = require('./auth');
const cartRouter = require('./cart');
const ordersRouter = require('./orders');
const authMiddleware = require('../middlewares/auth');

// 상품 API: GET/POST /api/products, GET/PUT/DELETE /api/products/:id
router.use('/api/products', productsRouter);

// 일괄 상품: GET/POST /dasin
router.use('/dasin', dasinRouter);

// 회원 API: GET /api/users, DELETE /api/users/:id
router.use('/api/users', usersRouter);

// 인증: POST /api/login, POST /api/refresh, GET /api/me, GET /api/auth/kakao|naver, /api/auth/*/callback
router.use('/api', authRouter);

// 장바구니: 로그인(토큰) 필수
// 예: GET/POST/PUT/DELETE /api/cart
router.use('/api/cart', authMiddleware, cartRouter);

// 주문: 로그인(토큰) 필수
// 예: POST /api/orders, GET /api/orders, GET /api/orders/:orderId
router.use('/api/orders', authMiddleware, ordersRouter);

module.exports = router;
