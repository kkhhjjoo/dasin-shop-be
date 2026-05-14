const express = require('express');
const router = express.Router();
const Product = require('../models/Product');

// GET /dasin - 상품 목록 조회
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

// POST /dasin - 상품 데이터 일괄 저장 (db.json 형식: { products: [...] })
router.post('/', async (req, res) => {
  try {
    const { products } = req.body;
    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({ error: 'body에 products 배열이 필요합니다.' });
    }

    const toInsert = products.map((p, i) => ({
      sku: (p.sku && String(p.sku).trim()) ? String(p.sku).trim() : `SKU-${Date.now()}-${i}`,
      rank: p.rank,
      name: p.name,
      description: p.description || '',
      price: p.price,
      originalPrice: p.originalPrice,
      discountRate: p.discountRate,
      imageUrl: p.imageUrl || '',
      badge: p.badge || '',
      category: p.category || '',
      variants: p.variants || [],
    }));

    await Product.deleteMany({});
    const result = await Product.insertMany(toInsert);
    res.json({ message: '저장 완료', count: result.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
