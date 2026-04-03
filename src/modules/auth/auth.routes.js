const express = require('express');
const router = express.Router();
const authController = require('./auth.controller');
const authMiddleware = require('../../middlewares/auth.middleware');
const multerUpload = require('../../middlewares/upload.middleware');
const upload = multerUpload.any();

router.post('/login', authController.login);
router.post('/vendor-login', authController.vendorLogin);
router.post('/vendor-register', upload, authController.vendorRegister);
router.get('/me', authMiddleware, authController.getMe);

module.exports = router;
