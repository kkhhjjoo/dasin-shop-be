const express = require('express');
const router = express.Router();
const orderController = require('../controllers/orderController');

// 내 주문 생성
router.post('/', orderController.createOrder);

// 내 주문 목록 조회
router.get('/', orderController.getMyOrders);

// 관리자 주문 목록 조회
router.get('/admin/all', orderController.getAllOrders);

// 내 주문 상세 조회
router.get('/:orderId', orderController.getOrder);

// 내 주문 취소
router.patch('/:orderId/cancel', orderController.cancelOrder);

// 주문 상태 변경 (관리자)
router.patch('/:orderId/status', orderController.updateOrderStatus);

module.exports = router;

