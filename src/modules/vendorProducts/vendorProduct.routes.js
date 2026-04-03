const express = require('express');
const router = express.Router();
const vendorProductController = require('./vendorProduct.controller');
const Authentication = require('../../middlewares/auth.middleware');

const upload = require('../../middlewares/upload.middleware');

// Apply Authentication middleware to populate req.user
router.post('/bulk-clone', Authentication, vendorProductController.bulkCloneProducts);
router.get('/vendor-products', Authentication, vendorProductController.getVendorProducts);
router.get('/:id', Authentication, vendorProductController.getVendorProductById);
router.patch('/:id', Authentication, upload.fields([{ name: 'image', maxCount: 1 }, { name: 'images', maxCount: 10 }]), vendorProductController.updateVendorProduct);
router.delete('/:id', Authentication, vendorProductController.deleteVendorProduct);

module.exports = router;
