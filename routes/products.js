const express = require('express');
const router = express.Router();
const Product = require('../models/Product');

// 닭가슴살 상품 목록 조회 (정렬: 인기순=rank, 등록순=newest, 낮은가격순=price)
router.get('/', async (req, res) => {
  try {
    const sort = req.query.sort || 'rank';
    const order = req.query.order === 'desc' ? -1 : 1;
    let sortOption = { rank: 1 };
    if (sort === 'newest') sortOption = { createdAt: -1 };
    if (sort === 'price') sortOption = { price: order };

    const products = await Product.find().sort(sortOption).lean();
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
