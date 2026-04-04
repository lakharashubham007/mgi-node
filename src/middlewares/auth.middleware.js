const jwt = require('jsonwebtoken');
const Admin = require('../modules/admins/admin.model');
const Vendor = require('../modules/vendors/vendor.model');
const Role = require('../modules/roles/role.model');

const Authentication = async (req, res, next) => {
    try {
        const token = req.headers.authorization?.split(' ')[1];
        if (!token) {
            return res.status(401).json({ message: 'Authentication required' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret_key');
        let user;

        if (decoded.type === 'vendor') {
            user = await Vendor.findById(decoded.id).populate({
                path: 'roleId',
                populate: { path: 'permissionIds' }
            });
            if (!user || user.isDeleted) {
                return res.status(401).json({ message: 'Vendor not found or inactive' });
            }
            user.userType = 'vendor';
        } else {
            user = await Admin.findById(decoded.id).populate({
                path: 'roleId',
                populate: { path: 'permissionIds' }
            });
            if (!user || !user.status) {
                return res.status(401).json({ message: 'Admin not found or inactive' });
            }
            user.userType = 'admin';
        }

        // Attach permissions to request for easy access in middleware
        req.user = user;
        req.userType = decoded.type === 'vendor' ? 'vendor' : 'admin';
        req.user.sub = decoded.id; // Map id to sub for the new middleware
        req.permissions = user.roleId?.permissionIds?.map(p => p.key) || [];

        next();
    } catch (error) {
        return res.status(401).json({ message: 'Invalid token' });
    }
};

module.exports = Authentication;
