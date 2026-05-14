const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    productPrice: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
    selectedOptions: [{ type: String }],
    itemTotal: { type: Number, required: true },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    items: [orderItemSchema],

    // 주문자 정보
    orderer: {
      name: { type: String, required: true },       // 성+이름
      phone: { type: String, required: true },      // 연락처
      email: { type: String, required: true },      // 이메일
    },

    // 한글 배송지 정보
    shippingAddress: {
      zipCode: { type: String, required: true },      // 우편번호 5자리
      province: { type: String, required: true },     // 도/광역시
      district: { type: String, required: true },     // 구/군/시
      address: { type: String, required: true },      // 상세주소
      addressDetail: { type: String, default: '' },   // 나머지 주소
      memo: { type: String, default: '' },            // 배송 메모
    },

    totalPrice: { type: Number, required: true },
    discountAmount: { type: Number, default: 0 },
    finalPrice: { type: Number, required: true },

    status: {
      type: String,
      enum: ['결제대기', '결제완료', '상품준비중', '배송중', '배송완료', '취소', '환불'],
      default: '결제대기',
    },

    payment: {
      method: { type: String },
      paidAt: { type: Date },
      transactionId: { type: String },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);
