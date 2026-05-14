const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Product = require('../models/Product');

// 허용된 결제 수단 (아임포트/PortOne 기준)
const ALLOWED_PAYMENT_METHODS = [
  'card',
  'kakaopay',
  'naverpay',
  'samsungpay',
  'payco',
  'tosspay',
  'phone',
  'trans',
  'vbank',
  'easypay',
];

// 동일 주문 중복 판단 시간 윈도우 (밀리초)
const DUPLICATE_ORDER_WINDOW_MS = 60 * 1000;

// 결제 정보 검증
// - payment가 없거나 비어있으면: 미결제 주문(결제대기)으로 간주하고 통과
// - 결제 시도된 주문(필드 일부라도 있는 경우)이면: 필수값/형식/금액 일치 검증
function validatePayment(payment, finalPrice) {
  if (!payment || typeof payment !== 'object') {
    return { ok: true, isPaid: false };
  }

  const hasAnyPaymentInfo =
    Boolean(payment.transactionId) ||
    Boolean(payment.paidAt) ||
    Boolean(payment.method);

  if (!hasAnyPaymentInfo) {
    return { ok: true, isPaid: false };
  }

  const transactionId = payment.transactionId
    ? String(payment.transactionId).trim()
    : '';
  if (!transactionId) {
    return { ok: false, message: '결제 거래번호(transactionId)가 없습니다.' };
  }

  const method = payment.method ? String(payment.method).trim() : '';
  if (!method || !ALLOWED_PAYMENT_METHODS.includes(method)) {
    return { ok: false, message: '유효하지 않은 결제 수단입니다.' };
  }

  if (!payment.paidAt) {
    return { ok: false, message: '결제 시간(paidAt)이 없습니다.' };
  }
  const paidAtDate = new Date(payment.paidAt);
  if (Number.isNaN(paidAtDate.getTime())) {
    return { ok: false, message: '결제 시간 형식이 올바르지 않습니다.' };
  }

  const now = Date.now();
  const FIVE_MIN = 5 * 60 * 1000;
  const ONE_DAY = 24 * 60 * 60 * 1000;
  if (paidAtDate.getTime() > now + FIVE_MIN) {
    return { ok: false, message: '결제 시간이 유효하지 않습니다. (미래 시점)' };
  }
  if (paidAtDate.getTime() < now - ONE_DAY) {
    return {
      ok: false,
      message: '결제 시간이 만료되어 주문을 생성할 수 없습니다.',
    };
  }

  if (!Number.isFinite(finalPrice) || finalPrice <= 0) {
    return { ok: false, message: '결제 금액이 올바르지 않습니다.' };
  }

  // 클라이언트가 결제 금액을 함께 전달한 경우 서버 계산값과 일치하는지 확인 (조작 방지)
  if (payment.amount != null) {
    const clientAmount = Number(payment.amount);
    if (!Number.isFinite(clientAmount) || clientAmount !== finalPrice) {
      return {
        ok: false,
        message: `결제 금액이 일치하지 않습니다. (요청: ${clientAmount}, 서버: ${finalPrice})`,
      };
    }
  }

  return { ok: true, isPaid: true };
}

// 동일 주문 구성(상품/수량) 비교용 키 생성
function buildItemsKey(items) {
  return items
    .map(
      (it) =>
        `${String(it.product)}#${(it.selectedOptions || []).slice().sort().join(',')}#${it.quantity}`,
    )
    .sort()
    .join('|');
}

// 중복 주문 체크
// 1) 동일 transactionId로 이미 생성된 주문이 있으면 강한 중복 (멱등성)
// 2) 동일 사용자가 짧은 시간 내에 동일 상품 구성/동일 금액으로 주문했으면 약한 중복 (더블 클릭 방지)
async function findDuplicateOrder({ userId, payment, finalPrice, items }) {
  const transactionId =
    payment && payment.transactionId
      ? String(payment.transactionId).trim()
      : '';

  if (transactionId) {
    const sameTx = await Order.findOne({
      'payment.transactionId': transactionId,
    });
    if (sameTx) {
      return { duplicate: true, reason: 'transactionId', order: sameTx };
    }
  }

  const since = new Date(Date.now() - DUPLICATE_ORDER_WINDOW_MS);
  const recentOrders = await Order.find({
    user: userId,
    finalPrice,
    createdAt: { $gte: since },
    status: { $nin: ['취소', '환불', 'cancelled', 'refunded'] },
  })
    .sort({ createdAt: -1 })
    .limit(5);

  if (recentOrders.length > 0) {
    const newKey = buildItemsKey(items);
    const recent = recentOrders.find(
      (o) => Array.isArray(o.items) && buildItemsKey(o.items) === newKey,
    );
    if (recent) {
      return { duplicate: true, reason: 'recent', order: recent };
    }
  }

  return { duplicate: false };
}

// 주문 생성
exports.createOrder = async (req, res) => {
  try {
    const userId = req.user._id;
    const {
      orderer,
      shippingAddress,
      payment,
      discountAmount = 0,
      items: clientItems,
    } = req.body;

    if (!orderer) {
      return res.status(400).json({ error: '주문자 정보가 필요합니다.' });
    }
    if (!shippingAddress) {
      return res.status(400).json({ error: '배송지 정보가 필요합니다.' });
    }

    const cart = await Cart.findOne({ user: userId }).populate('items.product');
    let items = [];

    // 1) 기본: 서버 장바구니 기준으로 주문 생성
    if (cart && Array.isArray(cart.items) && cart.items.length > 0) {
      items = cart.items
        .map((item) => {
          const product = item?.product;
          if (!product || !product._id || product.price == null) return null;
          const qty = Math.max(1, Number(item.quantity) || 1);
          const selectedOptions = Array.isArray(item.selectedOptions)
            ? item.selectedOptions.map((o) => String(o)).filter(Boolean)
            : [];

          return {
            product: product._id,
            productName: product.name,
            productPrice: product.price,
            quantity: qty,
            selectedOptions,
            itemTotal: product.price * qty,
          };
        })
        .filter(Boolean);
    } else if (Array.isArray(clientItems) && clientItems.length > 0) {
      // 2) 예외: 서버 Cart가 비어있으면 프론트 전달값으로 주문 생성 (가격은 DB 기준으로 재계산)
      const productIds = clientItems
        .map((it) => String(it.productId || it._id))
        .filter(Boolean);
      const products = await Product.find({ _id: { $in: productIds } }).lean();
      const productMap = new Map(products.map((p) => [String(p._id), p]));

      items = clientItems
        .map((raw) => {
          const productId = String(raw.productId || raw._id || '');
          const product = productMap.get(productId);
          if (!product) return null;
          const qty = Math.max(1, Number(raw.quantity) || 1);
          const selectedOptions = Array.isArray(raw.selectedOptions)
            ? raw.selectedOptions.map((o) => String(o)).filter(Boolean)
            : [];

          return {
            product: product._id,
            productName: product.name,
            productPrice: product.price,
            quantity: qty,
            selectedOptions,
            itemTotal: product.price * qty,
          };
        })
        .filter(Boolean);
    }

    // 3) 서버 Cart에 상품 참조 오류가 있어 비어졌다면, 프론트 전달값으로 한 번 더 fallback
    if (!items.length && Array.isArray(clientItems) && clientItems.length > 0) {
      const productIds = clientItems
        .map((it) => String(it.productId || it._id))
        .filter(Boolean);
      const products = await Product.find({ _id: { $in: productIds } }).lean();
      const productMap = new Map(products.map((p) => [String(p._id), p]));

      items = clientItems
        .map((raw) => {
          const productId = String(raw.productId || raw._id || '');
          const product = productMap.get(productId);
          if (!product) return null;
          const qty = Math.max(1, Number(raw.quantity) || 1);
          const selectedOptions = Array.isArray(raw.selectedOptions)
            ? raw.selectedOptions.map((o) => String(o)).filter(Boolean)
            : [];

          return {
            product: product._id,
            productName: product.name,
            productPrice: product.price,
            quantity: qty,
            selectedOptions,
            itemTotal: product.price * qty,
          };
        })
        .filter(Boolean);
    }

    if (!items.length) {
      return res.status(400).json({ error: '주문할 상품이 없습니다.' });
    }

    const totalPrice = items.reduce((sum, item) => sum + item.itemTotal, 0);
    const safeDiscount = Math.max(0, Number(discountAmount) || 0);
    const finalPrice = Math.max(0, totalPrice - safeDiscount);

    // 결제 정보 검증
    const paymentCheck = validatePayment(payment, finalPrice);
    if (!paymentCheck.ok) {
      return res.status(400).json({ error: paymentCheck.message });
    }

    // 중복 주문 체크
    const dup = await findDuplicateOrder({
      userId,
      payment,
      finalPrice,
      items,
    });
    if (dup.duplicate) {
      const message =
        dup.reason === 'transactionId'
          ? '이미 처리된 결제입니다. 동일한 거래번호로 생성된 주문이 존재합니다.'
          : '동일한 주문이 방금 전에 이미 생성되었습니다. 잠시 후 다시 시도해 주세요.';
      return res.status(409).json({ error: message, order: dup.order });
    }

    const order = await Order.create({
      user: userId,
      items,
      orderer,
      totalPrice,
      discountAmount: safeDiscount,
      finalPrice,
      shippingAddress,
      payment: payment || {},
      status: paymentCheck.isPaid ? '결제완료' : '결제대기',
    });

    // 주문 완료 후 서버 장바구니 비우기
    if (cart) {
      cart.items = [];
      await cart.save();
    }

    return res.status(201).json(order);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// 내 주문 목록 조회
exports.getMyOrders = async (req, res) => {
  try {
    const userId = req.user._id;
    const orders = await Order.find({ user: userId })
      .sort({ createdAt: -1 })
      .populate('user', 'email name')
      .lean();
    return res.json(orders);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// 관리자 주문 목록 조회
exports.getAllOrders = async (req, res) => {
  try {
    if (req.user?.user_type !== 'admin') {
      return res.status(403).json({ error: '관리자만 접근할 수 있습니다.' });
    }

    const orders = await Order.find({})
      .sort({ createdAt: -1 })
      .populate('user', 'email name')
      .lean();
    return res.json(orders);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// 주문 상세 조회
exports.getOrder = async (req, res) => {
  try {
    const userId = req.user._id;
    const { orderId } = req.params;

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ error: '주문을 찾을 수 없습니다.' });
    }
    if (order.user.toString() !== userId.toString()) {
      return res.status(403).json({ error: '접근 권한이 없습니다.' });
    }

    return res.json(order);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// 주문 취소
exports.cancelOrder = async (req, res) => {
  try {
    const userId = req.user._id;
    const { orderId } = req.params;

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ error: '주문을 찾을 수 없습니다.' });
    }
    if (order.user.toString() !== userId.toString()) {
      return res.status(403).json({ error: '접근 권한이 없습니다.' });
    }
    const cancellable = new Set(['결제대기', '결제완료', 'pending', 'paid']);
    if (!cancellable.has(order.status)) {
      return res
        .status(400)
        .json({ error: '이미 처리중인 주문은 취소할 수 없습니다.' });
    }

    order.status = '취소';
    await order.save();

    return res.json(order);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// 주문 상태 변경 (admin)
exports.updateOrderStatus = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { status } = req.body;

    const ORDER_STATUS_KO = [
      '결제대기',
      '결제완료',
      '상품준비중',
      '배송중',
      '배송완료',
      '취소',
      '환불',
    ];
    const EN_TO_KO = {
      pending: '결제대기',
      paid: '결제완료',
      preparing: '상품준비중',
      shipped: '배송중',
      delivered: '배송완료',
      cancelled: '취소',
      refunded: '환불',
    };

    const normalized = EN_TO_KO[status] || status;
    if (!ORDER_STATUS_KO.includes(normalized)) {
      return res.status(400).json({ error: '유효하지 않은 주문 상태입니다.' });
    }

    const order = await Order.findByIdAndUpdate(
      orderId,
      { status: normalized },
      { new: true },
    );
    if (!order) {
      return res.status(404).json({ error: '주문을 찾을 수 없습니다.' });
    }

    return res.json(order);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
