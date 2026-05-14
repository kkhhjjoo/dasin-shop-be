const express = require('express');
const router = express.Router();
const Product = require('../models/Product');

// 닭가슴살 상품 목록 조회 (페이지네이션: page, limit=6 / 정렬: rank, newest, price)
router.get('/', async (req, res) => {
  try {
    const sort = req.query.sort || 'rank';
    const order = req.query.order === 'desc' ? -1 : 1;
    let sortOption = { rank: 1 };
    if (sort === 'newest') sortOption = { createdAt: -1 };
    if (sort === 'price') sortOption = { price: order };

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 6));
    const skip = (page - 1) * limit;

    const [total, products] = await Promise.all([
      Product.countDocuments(),
      Product.find().sort(sortOption).skip(skip).limit(limit).lean(),
    ]);

    const list = products.map((p) => ({
      ...p,
      sku: p.sku != null && String(p.sku).trim() ? p.sku : (p._id ? String(p._id) : ''),
      options: getOptionsFromProduct(p),
    }));
    const totalPages = Math.ceil(total / limit);

    res.json({
      products: list,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function getOptionsFromProduct(p) {
  const opts = Array.isArray(p.options) && p.options.length > 0 ? p.options : null;
  if (opts) return opts;
  const vars = Array.isArray(p.variants) ? p.variants : [];
  if (vars.length === 0) return [];
  const choices = vars
    .map((v) => {
      if (v == null) return '';
      if (typeof v === 'string') return v.trim();
      if (typeof v === 'object' && typeof v.name === 'string') return v.name.trim();
      return String(v).trim();
    })
    .filter(Boolean);
  return choices.length ? [{ label: '옵션', choices }] : [];
}

// 상품 단건 조회
router.get('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id).lean();
    if (!product) return res.status(404).json({ error: '상품을 찾을 수 없습니다.' });
    const options = getOptionsFromProduct(product);
    res.json({ ...product, options });
  } catch (err) {
    if (err.name === 'CastError') return res.status(400).json({ error: '잘못된 ID입니다.' });
    res.status(500).json({ error: err.message });
  }
});

// 상품 등록
router.post('/', async (req, res) => {
  try {
    const { sku, name, description, price, originalPrice, discountRate, imageUrl, badge, category, rank, variants, options } = req.body;
    const skuTrim = sku != null ? String(sku).trim() : '';
    if (!skuTrim) {
      return res.status(400).json({ error: 'SKU(상품 ID)는 필수입니다.' });
    }
    if (!name || name.toString().trim() === '') {
      return res.status(400).json({ error: '상품명은 필수입니다.' });
    }
    if (price == null || Number(price) < 0) {
      return res.status(400).json({ error: '가격을 올바르게 입력해 주세요.' });
    }
    const optionsNorm = Array.isArray(options)
      ? options.map((o) => ({ label: o && String(o.label || '').trim(), choices: Array.isArray(o.choices) ? o.choices.map((c) => String(c).trim()).filter(Boolean) : [] })).filter((o) => o.label || o.choices.length > 0)
      : [];
    const product = await Product.create({
      sku: skuTrim,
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
      options: optionsNorm,
    });
    res.status(201).json(product);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: '이미 사용 중인 SKU(상품 ID)입니다.' });
    res.status(500).json({ error: err.message });
  }
});

// 상품 수정
router.put('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: '상품을 찾을 수 없습니다.' });
    const { sku, name, description, price, originalPrice, discountRate, imageUrl, badge, category, rank, variants, options } = req.body;
    if (options !== undefined) {
      const optionsNorm = Array.isArray(options)
        ? options.map((o) => ({ label: o && String(o.label || '').trim(), choices: Array.isArray(o.choices) ? o.choices.map((c) => String(c).trim()).filter(Boolean) : [] })).filter((o) => o.label || (o.choices && o.choices.length > 0))
        : [];
      product.options = optionsNorm;
      product.markModified('options');
    }
    if (sku != null) {
      const skuTrim = String(sku).trim();
      if (!skuTrim) return res.status(400).json({ error: 'SKU(상품 ID)는 비워둘 수 없습니다.' });
      product.sku = skuTrim;
    }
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
    res.json(product.toObject ? product.toObject() : product);
  } catch (err) {
    if (err.name === 'CastError') return res.status(400).json({ error: '잘못된 ID입니다.' });
    if (err.code === 11000) return res.status(409).json({ error: '이미 사용 중인 SKU(상품 ID)입니다.' });
    if (err.name === 'ValidationError') return res.status(400).json({ error: err.message || '입력값을 확인해 주세요.' });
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
