const express = require('express');
const authController = require('../../modules/auth/auth.controller');
const categoryController = require('../../modules/categories/category.controller');
const customerController = require('../../modules/customers/customer.controller');
const websiteController = require('../../modules/website/website.controller');
const analyticsRoutes = require('../../modules/analytics/analytics.routes');

const router = express.Router();

router.get('/health', (req, res) => {
    res.json({ status: 'OK', message: 'MgiBasket API is running' });
});

const multerUpload = require('../../middlewares/upload.middleware');
const upload = multerUpload.any();

router.post('/login', authController.login);
router.post('/vendor-login', authController.vendorLogin);
router.post('/vendor-register', upload, authController.vendorRegister);

router.get('/admin-image/:id', authController.getPublicProfileImage);
router.get('/category-image/:id', categoryController.getPublicCategoryImage);

// ─── Website Customer Auth (Public) ──────────────────────────────
router.post('/website/customer/send-otp', customerController.sendOTP);
router.post('/website/customer/verify-otp', customerController.verifyOTP);

// ─── Website Public Data APIs ────────────────────────────────────
router.get('/website/categories', websiteController.getCategories);
router.get('/website/subcategories', websiteController.getSubcategories);
router.get('/website/brands', websiteController.getBrands);
router.get('/website/vendors', websiteController.getVendors);
router.get('/website/vendor/:id', websiteController.getVendorById);
router.get('/website/home-products', websiteController.getHomeProducts);
router.get('/website/products', websiteController.getProducts);
router.get('/website/product/:id', websiteController.getProductById);
router.get('/website/product/:id/vendors', websiteController.getProductVendors);




//change
router.get('/website/customer/reverse-geocode', customerController.reverseGeocode);
router.get('/website/customer/search-location', customerController.searchLocation);
//=>

// ─── Visitor Analytics (Public, fire-and-forget) ──────────────────
router.use('/analytics', analyticsRoutes);

module.exports = router;
