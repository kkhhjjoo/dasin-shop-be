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

// 상품 단건 조회
router.get('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id).lean();
    if (!product) return res.status(404).json({ error: '상품을 찾을 수 없습니다.' });
    res.json(product);
  } catch (err) {
    if (err.name === 'CastError') return res.status(400).json({ error: '잘못된 ID입니다.' });
    res.status(500).json({ error: err.message });
  }
});

// 상품 등록
router.post('/', async (req, res) => {
  try {
    const { name, description, price, originalPrice, discountRate, imageUrl, badge, category, rank, variants } = req.body;
    if (!name || name.toString().trim() === '') {
      return res.status(400).json({ error: '상품명은 필수입니다.' });
    }
    if (price == null || Number(price) < 0) {
      return res.status(400).json({ error: '가격을 올바르게 입력해 주세요.' });
    }
    const product = await Product.create({
      name: String(name).trim(),
      description: description != null ? String(description) : '',
      price: Number(price),
      originalPrice: originalPrice != null ? Number(originalPrice) : undefined,
      discountRate: discountRate != null ? Number(discountRate) : undefined,
      imageUrl: imageUrl != null ? String(imageUrl) : '',
      badge: badge != null ? String(badge) : '',
      category: category != null ? String(category) : '닭가슴살',
      rank: rank != null ? Number(rank) : undefined,
      variants: Array.isArray(variants) ? variants : [],
    });
    res.status(201).json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 상품 수정
router.put('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: '상품을 찾을 수 없습니다.' });
    const { name, description, price, originalPrice, discountRate, imageUrl, badge, category, rank, variants } = req.body;
    if (name != null) product.name = String(name).trim();
    if (description != null) product.description = String(description);
    if (price != null) product.price = Number(price);
    if (originalPrice != null) product.originalPrice = Number(originalPrice);
    if (discountRate != null) product.discountRate = Number(discountRate);
    if (imageUrl != null) product.imageUrl = String(imageUrl);
    if (badge != null) product.badge = String(badge);
    if (category != null) product.category = String(category);
    if (rank != null) product.rank = Number(rank);
    if (Array.isArray(variants)) product.variants = variants;
    await product.save();
    res.json(product);
  } catch (err) {
    if (err.name === 'CastError') return res.status(400).json({ error: '잘못된 ID입니다.' });
    res.status(500).json({ error: err.message });
  }
});

// 상품 삭제
router.delete('/:id', async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ error: '상품을 찾을 수 없습니다.' });
    res.json({ message: '삭제되었습니다.' });
  } catch (err) {
    if (err.name === 'CastError') return res.status(400).json({ error: '잘못된 ID입니다.' });
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
