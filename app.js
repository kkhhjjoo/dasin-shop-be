require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bodyParser = require('body-parser');
const cors = require('cors');
const app = express();

app.use(express.json());
app.use(cors({ origin: '*' }));
app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.json());

app.use(express.static('public'));
app.get('/', (req, res) => {
  res.send('서버 실행 성공');
});

const productsRouter = require('./routes/products');
const dasinRouter = require('./routes/dasin');
const usersRouter = require('./routes/users');
app.use('/api/products', productsRouter);
app.use('/dasin', dasinRouter);
app.use('/api/users', usersRouter);

const mongoURI = process.env.LOCAL_DB_ADDRESS;
mongoose
  .connect(mongoURI)
  .then(() => console.log('Mongoose connected'))
  .catch((err) => console.log('DB connection fail'.err));

app.listen(process.env.PORT || 8080, () => {
  console.log('server on');
});
