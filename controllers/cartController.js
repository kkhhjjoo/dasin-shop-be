const Cart = require('../models/Cart');

// 로그인된 유저의 장바구니 조회
exports.getCart = async (req, res) => {
  try {
    const userId = req.user._id;
    const cart = await Cart.findOne({ user: userId }).populate('items.product');
    if (!cart) {
      cart = new Cart({ userId })
      await cart.save();
    }
    const existItem = cart.items.find((item) => item.product.equals(product) && item.selectedOptions === selectedOptions)
    if (existItem) { 
      throw new Error('아이템이 이미 카트에 담겨있습니다.')
    }
    //카트에 아이템을 추가
    cart.items == [...cart.items, { product, selectedOptions, quantity }]
    await cart.save();
    res.status(200).json({status: 'success', data: cart, cartItemQty: cart.items.length})
  } catch (err) {
    return res.status(400).json({ status: 'fail',error: err.message });
  }
};

// 장바구니에 상품 추가/수량 증가
exports.addItem = async (req, res) => {
  try {
    const userId = req.user._id;
    const { productId, quantity = 1, selectedOptions } = req.body;

    if (!productId) {
      return res.status(400).json({ error: 'productId가 필요합니다.' });
    }

    const qty = Number(quantity) || 1;
    if (qty < 1) {
      return res.status(400).json({ error: '수량은 1 이상이어야 합니다.' });
    }

    const normOptions = Array.isArray(selectedOptions)
      ? selectedOptions.map((o) => String(o)).filter(Boolean)
      : [];

    let cart = await Cart.findOne({ user: userId });
    if (!cart) {
      cart = await Cart.create({
        user: userId,
        items: [{ product: productId, quantity: qty, selectedOptions: normOptions }],
      });
      return res.status(201).json(cart);
    }

    const sameItemIndex = cart.items.findIndex((item) => {
      const a = (item.selectedOptions || []).map(String).sort();
      const b = normOptions.slice().map(String).sort();
      return item.product.toString() === String(productId) && JSON.stringify(a) === JSON.stringify(b);
    });

    if (sameItemIndex >= 0) {
      cart.items[sameItemIndex].quantity += qty;
    } else {
      cart.items.push({ product: productId, quantity: qty, selectedOptions: normOptions });
    }

    await cart.save();
    const populated = await cart.populate('items.product');
    return res.status(200).json(populated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// 장바구니 수량 변경
exports.updateItem = async (req, res) => {
  try {
    const userId = req.user._id;
    const { productId, quantity, selectedOptions } = req.body;

    if (!productId) {
      return res.status(400).json({ error: 'productId가 필요합니다.' });
    }
    if (quantity == null) {
      return res.status(400).json({ error: 'quantity가 필요합니다.' });
    }

    const qty = Number(quantity);
    if (Number.isNaN(qty) || qty < 0) {
      return res.status(400).json({ error: '수량은 0 이상 숫자여야 합니다.' });
    }

    const normOptions = Array.isArray(selectedOptions)
      ? selectedOptions.map((o) => String(o)).filter(Boolean)
      : [];

    const cart = await Cart.findOne({ user: userId });
    if (!cart) {
      return res.status(404).json({ error: '장바구니가 존재하지 않습니다.' });
    }

    const sameItemIndex = cart.items.findIndex((item) => {
      const a = (item.selectedOptions || []).map(String).sort();
      const b = normOptions.slice().map(String).sort();
      return item.product.toString() === String(productId) && JSON.stringify(a) === JSON.stringify(b);
    });

    if (sameItemIndex < 0) {
      return res.status(404).json({ error: '해당 상품이 장바구니에 없습니다.' });
    }

    if (qty === 0) {
      cart.items.splice(sameItemIndex, 1);
    } else {
      cart.items[sameItemIndex].quantity = qty;
    }

    await cart.save();
    const populated = await cart.populate('items.product');
    return res.status(200).json(populated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

// 장바구니에서 상품 제거
exports.removeItem = async (req, res) => {
  try {
    const userId = req.user._id;
    const { productId, selectedOptions } = req.body;

    if (!productId) {
      return res.status(400).json({ error: 'productId가 필요합니다.' });
    }

    const normOptions = Array.isArray(selectedOptions)
      ? selectedOptions.map((o) => String(o)).filter(Boolean)
      : [];

    const cart = await Cart.findOne({ user: userId });
    if (!cart) {
      return res.status(404).json({ error: '장바구니가 존재하지 않습니다.' });
    }

    const beforeLength = cart.items.length;
    cart.items = cart.items.filter((item) => {
      const a = (item.selectedOptions || []).map(String).sort();
      const b = normOptions.slice().map(String).sort();
      return !(item.product.toString() === String(productId) && JSON.stringify(a) === JSON.stringify(b));
    });

    if (cart.items.length === beforeLength) {
      return res.status(404).json({ error: '해당 상품이 장바구니에 없습니다.' });
    }

    await cart.save();
    const populated = await cart.populate('items.product');
    return res.status(200).json(populated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

