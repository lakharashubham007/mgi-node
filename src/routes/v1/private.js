const express = require('express');
const Authentication = require('../../middlewares/auth.middleware');
const Authorization = require('../../middlewares/authorization.middleware');
const authController = require('../../modules/auth/auth.controller');
const roleRoutes = require('../../modules/roles/role.routes');
const adminRoutes = require('../../modules/admins/admin.routes');
const permissionController = require('../../modules/permissions/permission.controller');
const sidebarController = require('../../modules/sidebar/sidebar.controller');
const upload = require('../../middlewares/upload.middleware');
const router = express.Router();

const categoryRoutes = require('../../modules/categories/category.routes');
const subcategoryRoutes = require('../../modules/subcategories/subcategory.routes');
const brandRoutes = require('../../modules/brands/brand.routes');

const attributeRoutes = require('../../modules/attributes/attribute.routes');
const variantTypeRoutes = require('../../modules/variantTypes/variantType.routes');
const unitRoutes = require('../../modules/units/unit.routes');
const addonRoutes = require('../../modules/addons/addon.routes');
const productRoutes = require('../../modules/products/product.routes');
const taxRoutes = require('../../modules/taxes/tax.routes');
const vendorRoutes = require('../../modules/vendors/vendor.routes');
const vendorProductRoutes = require('../../modules/vendorProducts/vendorProduct.routes');
const orderRoutes = require('../../modules/orders/order.routes');
const walletRoutes = require('../../modules/wallet/wallet.routes');
const settingRoutes = require('../../modules/settings/setting.routes');
const mgiRoutes = require('../../modules/mgi/mgi.routes');


router.get('/me', Authentication, authController.getMe);
router.put('/update-profile', Authentication, upload.single('profileImage'), authController.updateProfile);
router.delete('/delete-profile-image', Authentication, authController.deleteProfileImage);
router.get('/debug-routes', (req, res) => {
    const routes = router.stack.map(s => s.route ? s.route.path : s.name);
    res.json(routes);
});
// Admins (Staff)
router.use('/admins', adminRoutes);
// Roles
router.use('/roles', roleRoutes);
// Product Management Masters
router.use('/categories', categoryRoutes);
router.use('/subcategories', subcategoryRoutes);
router.use('/brands', brandRoutes);
router.use('/attributes', attributeRoutes);
router.use('/variant-types', variantTypeRoutes);
router.use('/units', unitRoutes);
router.use('/settings', settingRoutes);
router.use('/addons', addonRoutes);
router.use('/products', productRoutes);
router.use('/taxes', taxRoutes);
router.use('/orders', orderRoutes);
// Vendor Management
router.use('/vendors', vendorRoutes);
router.use('/vendor-products', vendorProductRoutes);


//testing
// Permissions
router.post('/permissions/create-permission', Authentication, permissionController.createPermission);
router.get('/permissions/get-permissions', Authentication, permissionController.getPermissions);
router.put('/permissions/update-permission/:id', Authentication, permissionController.updatePermission);
router.delete('/permissions/delete-permission/:id', Authentication, permissionController.deletePermission);

// Sidebar Menus
router.post('/sidebar/create-menu', Authentication, sidebarController.createSidebarMenu);
router.get('/sidebar/get-menus', Authentication, sidebarController.getSidebarMenus);
router.get('/sidebar/get-all-menus', Authentication, sidebarController.getAllSidebarMenus);
router.put('/sidebar/update-menu/:id', Authentication, sidebarController.updateSidebarMenu);
router.delete('/sidebar/delete-menu/:id', Authentication, sidebarController.deleteSidebarMenu);

// ─── Website Private Routes (Customer JWT) ───────────────────────
const customerAuth = require('../../middlewares/customerAuth.middleware');
const customerController = require('../../modules/customers/customer.controller');
const cartController = require('../../modules/cart/cart.controller');
const orderController = require('../../modules/orders/order.controller');
const notificationController = require('../../modules/notifications/notification.controller');
const multerUpload = require('../../middlewares/upload.middleware');
const profileUpload = multerUpload.single('profileImage');

router.get('/website/customer/profile', customerAuth, customerController.getProfile);
router.post('/website/customer/logout', customerAuth, customerController.logout);
router.put('/website/customer/profile', customerAuth, profileUpload, customerController.updateProfile);
router.post('/website/customer/address', customerAuth, customerController.addAddress);
router.put('/website/customer/address/:addressId', customerAuth, customerController.updateAddress);
router.delete('/website/customer/address/:addressId', customerAuth, customerController.deleteAddress);
router.get('/website/cart', customerAuth, cartController.getCart);
router.post('/website/cart/add', customerAuth, cartController.addToCart);
router.patch('/website/cart/update', customerAuth, cartController.updateCartItem);
router.delete('/website/cart/remove/:itemId', customerAuth, cartController.removeFromCart);
router.delete('/website/cart/clear', customerAuth, cartController.clearCart);
router.post('/website/orders/place', customerAuth, orderController.placeOrder);
router.get('/website/orders/my-orders', customerAuth, orderController.getMyOrders);
router.get('/website/orders/number/:orderNumber', customerAuth, orderController.getOrdersByOrderNumber);
router.get('/website/orders/:id', customerAuth, orderController.getOrderById);
router.patch('/website/orders/:id/cancel', customerAuth, orderController.cancelOrder);

// Wallet Routes
router.use('/website/wallet', customerAuth, walletRoutes);
// Razorpay Payment Routes
router.post('/website/orders/razorpay/create-order', customerAuth, orderController.createRazorpayOrder);
router.post('/website/orders/razorpay/verify-payment', customerAuth, orderController.verifyRazorpayPayment);
router.get('/website/notifications', customerAuth, notificationController.getCustomerNotifications);

// ─── MGI Affiliate Routes ──────────────────────────────────────────
router.use('/website/mgi', customerAuth, mgiRoutes);
router.patch('/website/notifications/read-all', customerAuth, notificationController.markAsRead);


//change
router.post('/website/customer/update-location', customerAuth, customerController.updateLocation);
//=>


module.exports = router;
