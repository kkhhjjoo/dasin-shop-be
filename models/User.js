const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true },
    nickname: { type: String, default: '' },
    name: { type: String, required: true },
    user_type: {
      type: String,
      required: true,
      enum: ['customer', 'admin'],
    },
    password: { type: String, required: true },
    address: { type: String, default: '' },
    birthDate: { type: Date },
    gender: { type: String, enum: ['male', 'female', ''], default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
