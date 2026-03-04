const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String, default: '' },
  price: { type: Number, required: true },
  originalPrice: { type: Number },
  discountRate: { type: Number },
  imageUrl: { type: String, default: '' },
  badge: { type: String, default: '' },
  category: { type: String, default: '닭가슴살' },
  variants: [{ name: String }],
  rank: { type: Number },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Product', productSchema);
