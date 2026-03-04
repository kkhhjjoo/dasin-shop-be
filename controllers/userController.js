const bcrypt = require('bcryptjs');
const User = require('../models/User');

// 프론트 SignUp 폼 필드: email, nickname, password, passwordConfirm, name,
// birthYear, birthMonth, birthDay, gender, address

const emailRegex = /^[^\s@]+@[^\s@]+?\.[^\s@]+$/;
const nameRegex = /^[가-힣a-zA-Z0-9\s]+$/;

/** 회원가입용 body 검증 (폼 필드에 맞춤) */
function validateSignUpBody(body) {
  const { email, nickname, password, passwordConfirm, name } = body;
  const errors = [];
  const trimmedEmail = email ? String(email).trim() : '';
  const trimmedNickname = nickname ? String(nickname).trim() : '';
  const trimmedName = name ? String(name).trim() : '';

  if (!trimmedEmail) errors.push('email은 필수입니다.');
  if (!trimmedNickname) errors.push('nickname은 필수입니다.');
  if (!password || !String(password).trim()) errors.push('password는 필수입니다.');
  if (password !== passwordConfirm) errors.push('비밀번호가 일치하지 않습니다.');
  if (!trimmedName) errors.push('name은 필수입니다.');

  if (trimmedEmail && !emailRegex.test(trimmedEmail)) {
    errors.push('이메일 형식이 올바르지 않습니다.');
  }

  if (password && String(password).length < 8) {
    errors.push('비밀번호는 8자 이상이어야 합니다.');
  } else if (password && String(password).length > 64) {
    errors.push('비밀번호는 64자 이하이어야 합니다.');
  } else if (password) {
    const simplePasswords = ['password', '1234', '12345', '123456', '12345678'];
    if (simplePasswords.includes(String(password).toLowerCase())) {
      errors.push('너무 쉬운 비밀번호입니다. 다른 비밀번호를 사용해 주세요.');
    }
  }

  if (trimmedName && !nameRegex.test(trimmedName)) {
    errors.push('이름에는 특수문자나 이모지를 입력할 수 없습니다.');
  }

  return errors;
}

/** 생년월일 문자열 → Date */
function toBirthDate(year, month, day) {
  if (!year || !month || !day) return undefined;
  const y = parseInt(year, 10);
  const m = parseInt(month, 10) - 1;
  const d = parseInt(day, 10);
  if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) return undefined;
  const date = new Date(y, m, d);
  if (date.getFullYear() !== y || date.getMonth() !== m || date.getDate() !== d) return undefined;
  return date;
}

// 유저 목록 조회 (선택: user_type, 정렬)
exports.listUsers = async (req, res) => {
  try {
    const { user_type, sort = 'createdAt', order = 'desc' } = req.query;
    const filter = {};
    if (user_type) filter.user_type = user_type;

    const sortOption = { [sort]: order === 'desc' ? -1 : 1 };
    const users = await User.find(filter).select('-password').sort(sortOption).lean();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// 유저 단건 조회 (id)
exports.getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password').lean();
    if (!user) return res.status(404).json({ error: '유저를 찾을 수 없습니다.' });
    res.json(user);
  } catch (err) {
    if (err.name === 'CastError') return res.status(400).json({ error: '잘못된 ID입니다.' });
    res.status(500).json({ error: err.message });
  }
};

// 유저 생성 (SignUp 폼에 맞춤)
exports.createUser = async (req, res) => {
  try {
    const {
      email,
      nickname,
      password,
      passwordConfirm,
      name,
      birthYear,
      birthMonth,
      birthDay,
      gender,
      address,
    } = req.body;

    const validationErrors = validateSignUpBody(req.body);
    if (validationErrors.length > 0) {
      return res.status(400).json({
        error: validationErrors.join(' '),
        fields: validationErrors,
      });
    }

    const userType = req.body.user_type && ['customer', 'admin'].includes(req.body.user_type)
      ? req.body.user_type
      : 'customer';

    const birthDate = toBirthDate(birthYear, birthMonth, birthDay);
    const normalizedGender = ['male', 'female'].includes(gender) ? gender : '';

    const hashedPassword = await bcrypt.hash(String(password), 10);

    const user = await User.create({
      email: String(email).trim(),
      nickname: String(nickname || '').trim(),
      name: String(name).trim(),
      user_type: userType,
      password: hashedPassword,
      address: address != null ? String(address).trim() : '',
      birthDate: birthDate || undefined,
      gender: normalizedGender,
    });

    const obj = user.toObject();
    delete obj.password;
    res.status(201).json(obj);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: '이미 사용 중인 이메일입니다.' });
    }
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: err.message });
  }
};

// 유저 수정 (폼 필드에 맞춤)
exports.updateUser = async (req, res) => {
  try {
    const {
      email,
      nickname,
      name,
      user_type,
      password,
      address,
      birthYear,
      birthMonth,
      birthDay,
      gender,
    } = req.body;

    const update = {};
    if (email !== undefined) update.email = String(email).trim();
    if (nickname !== undefined) update.nickname = String(nickname).trim();
    if (name !== undefined) update.name = String(name).trim();
    if (user_type !== undefined) {
      if (!['customer', 'admin'].includes(user_type)) {
        return res.status(400).json({ error: 'user_type은 customer 또는 admin이어야 합니다.' });
      }
      update.user_type = user_type;
    }
    if (password !== undefined) {
      update.password = await bcrypt.hash(String(password), 10);
    }
    if (address !== undefined) update.address = String(address).trim();
    if (birthYear !== undefined || birthMonth !== undefined || birthDay !== undefined) {
      const birthDate = toBirthDate(
        birthYear ?? req.body.birthYear,
        birthMonth ?? req.body.birthMonth,
        birthDay ?? req.body.birthDay
      );
      update.birthDate = birthDate || null;
    }
    if (gender !== undefined) {
      update.gender = ['male', 'female', ''].includes(gender) ? gender : '';
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { new: true, runValidators: true }
    )
      .select('-password')
      .lean();

    if (!user) return res.status(404).json({ error: '유저를 찾을 수 없습니다.' });
    res.json(user);
  } catch (err) {
    if (err.name === 'CastError') return res.status(400).json({ error: '잘못된 ID입니다.' });
    if (err.code === 11000) {
      return res.status(409).json({ error: '이미 사용 중인 이메일입니다.' });
    }
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: err.message });
  }
};

// 유저 삭제
exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ error: '유저를 찾을 수 없습니다.' });
    res.status(204).send();
  } catch (err) {
    if (err.name === 'CastError') return res.status(400).json({ error: '잘못된 ID입니다.' });
    res.status(500).json({ error: err.message });
  }
};
