const express = require('express');
const vendorController = require('./vendor.controller');
const Authentication = require('../../middlewares/auth.middleware');
const Authorization = require('../../middlewares/authorization.middleware');
const multerUpload = require('../../middlewares/upload.middleware');

const router = express.Router();

// Configure file uploads for both static documents and dynamic custom documents
const upload = multerUpload.any();

// Self-management for vendors (no Authorization middleware needed)
router.get('/self', Authentication, vendorController.getSelfVendor);
router.put('/self', upload, Authentication, vendorController.updateSelfVendor);
router.post('/self/kyc-verify', Authentication, vendorController.verifyKYC);

// Apply Authentication and Authorization directly on each route (Admin only)
router.post('/add-vendor', upload, Authentication, Authorization, vendorController.createVendor);
router.get('/all-vendors', Authentication, Authorization, vendorController.getAllVendors);
router.get('/vendor/:id', Authentication, Authorization, vendorController.getVendorById);
router.put('/update-vendor/:id', upload, Authentication, Authorization, vendorController.updateVendor);
router.patch('/update-status/:id', Authentication, Authorization, vendorController.updateVendorStatus);
router.delete('/delete-vendor/:id', Authentication, Authorization, vendorController.deleteVendor);

module.exports = router;
