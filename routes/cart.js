const express = require('express');
const router = express.Router();
const cartController = require('../controllers/cartController');
const authMiddleware = require('../middlewares/auth');

// 장바구니 조회 (로그인 필수)
router.get('/', authMiddleware, cartController.getCart);

// 장바구니에 상품 추가/수량 증가
router.post('/', authMiddleware, cartController.addItem);

// 장바구니 수량 변경
router.put('/', authMiddleware, cartController.updateItem);

// 장바구니에서 상품 제거
router.delete('/', authMiddleware, cartController.removeItem);

module.exports = router;

