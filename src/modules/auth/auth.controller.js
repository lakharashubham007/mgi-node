const Admin = require('../admins/admin.model');
const Vendor = require('../vendors/vendor.model');
const Role = require('../roles/role.model');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');

const generateVendorCode = async () => {
    const today = new Date();
    const month = today.getMonth(); // 0 is Jan, 3 is April
    const year = today.getFullYear();

    let startYear, endYear;
    if (month >= 3) { // FY starts in April
        startYear = year;
        endYear = year + 1;
    } else {
        startYear = year - 1;
        endYear = year;
    }

    const fyPart = `${startYear}-${endYear.toString().slice(-2)}`;

    const lastVendor = await Vendor.findOne({
        vendorCode: { $regex: `^VND-${fyPart}-` }
    }).sort({ createdAt: -1 });

    let nextSeq = 1;
    if (lastVendor && lastVendor.vendorCode) {
        const parts = lastVendor.vendorCode.split('-');
        const lastSeq = parseInt(parts[parts.length - 1], 10);
        if (!isNaN(lastSeq)) {
            nextSeq = lastSeq + 1;
        }
    }

    const paddedSeq = nextSeq.toString().padStart(3, '0');
    return `VND-${fyPart}-${paddedSeq}`;
};

exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;

        const admin = await Admin.findOne({ email }).populate({
            path: 'roleId',
            populate: { path: 'permissionIds' }
        });

        if (!admin || admin.isDeleted) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const isMatch = await bcrypt.compare(password, admin.password);
        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const permissions = admin.roleId?.permissionIds?.map(p => p.key) || [];

        const token = jwt.sign(
            { id: admin._id, email: admin.email, type: 'admin' },
            process.env.JWT_SECRET || 'secret_key',
            { expiresIn: '24h' }
        );

        res.json({
            token,
            user: {
                id: admin._id,
                name: admin.name,
                email: admin.email,
                role: admin.roleId?.name,
                profileImage: admin.profileImage,
                userType: 'admin',
                permissions
            }
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.vendorLogin = async (req, res) => {
    try {
        const { email, password } = req.body;

        const vendor = await Vendor.findOne({ email }).populate({
            path: 'roleId',
            populate: { path: 'permissionIds' }
        });

        if (!vendor || vendor.isDeleted) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const isMatch = await bcrypt.compare(password, vendor.password);
        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const permissions = vendor.roleId?.permissionIds?.map(p => p.key) || [];

        const token = jwt.sign(
            { id: vendor._id, email: vendor.email, type: 'vendor' },
            process.env.JWT_SECRET || 'secret_key',
            { expiresIn: '24h' }
        );

        res.json({
            token,
            user: {
                id: vendor._id,
                name: vendor.ownerName,
                businessName: vendor.businessName,
                email: vendor.email,
                role: vendor.roleId?.name || 'Vendor',
                profileImage: vendor.profileImage,
                userType: 'vendor',
                status: vendor.status,
                permissions
            }
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.vendorRegister = async (req, res) => {
    try {
        const { businessName, ownerName, email, phone, password, serviceType } = req.body;

        const existingVendor = await Vendor.findOne({ email });
        if (existingVendor) {
            return res.status(400).json({ message: 'Vendor with this email already exists' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        let role = await Role.findOne({ name: 'Vendor' });
        if (!role) {
            role = await Role.create({ name: 'Vendor', description: 'Default Vendor Role', permissionIds: [] });
        }

        const vendorCode = await generateVendorCode();

        const vendor = new Vendor({
            businessName,
            ownerName,
            email,
            phone,
            password: hashedPassword,
            vendorCode,
            roleId: role._id,
            status: 'draft',
            serviceType: serviceType || '',
        });

        if (req.files && req.files.length > 0) {
            const profileImageFile = req.files.find(f => f.fieldname === 'profileImage');
            if (profileImageFile) {
                vendor.profileImage = profileImageFile.path;
            }
        }

        await vendor.save();

        const token = jwt.sign(
            { id: vendor._id, email: vendor.email, type: 'vendor' },
            process.env.JWT_SECRET || 'secret_key',
            { expiresIn: '24h' }
        );

        res.json({
            token,
            user: {
                id: vendor._id,
                name: vendor.ownerName,
                businessName: vendor.businessName,
                email: vendor.email,
                role: role.name,
                userType: 'vendor',
                status: vendor.status,
                profileImage: vendor.profileImage,
                permissions: []
            }
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.getMe = async (req, res) => {
    try {
        const user = req.user;
        const userType = req.userType;
        res.json({
            id: user._id,
            name: userType === 'vendor' ? user.ownerName : user.name,
            businessName: userType === 'vendor' ? user.businessName : undefined,
            email: user.email,
            role: user.roleId?.name,
            profileImage: user.profileImage,
            userType: userType,
            status: user.status,
            permissions: req.permissions
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.updateProfile = async (req, res) => {
    try {
        const { name, ownerName, currentPassword, newPassword } = req.body || {};

        // Polymorphic user handling
        const isVendor = req.user.userType === 'vendor';
        const Model = isVendor ? Vendor : Admin;
        const user = await Model.findById(req.user._id);

        if (isVendor) {
            if (ownerName || name) user.ownerName = ownerName || name;
        } else {
            if (name) user.name = name;
        }

        if (req.file) {
            if (user.profileImage) {
                const oldPath = path.join(__dirname, '../../../', user.profileImage);
                if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
            }
            user.profileImage = `uploads/profiles/${req.file.filename}`;
        }

        if (currentPassword && newPassword) {
            const isMatch = await bcrypt.compare(currentPassword, user.password);
            if (!isMatch) {
                return res.status(400).json({ message: 'Current password does not match' });
            }
            user.password = await bcrypt.hash(newPassword, 10);
        }

        await user.save();

        res.json({
            message: 'Profile updated successfully',
            user: {
                id: user._id,
                name: isVendor ? user.ownerName : user.name,
                email: user.email,
                profileImage: user.profileImage,
                userType: req.user.userType,
                status: user.status
            }
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.deleteProfileImage = async (req, res) => {
    try {
        const isVendor = req.user.userType === 'vendor';
        const Model = isVendor ? Vendor : Admin;
        const user = await Model.findById(req.user._id);

        if (user.profileImage) {
            const imagePath = path.join(__dirname, '../../../', user.profileImage);
            if (fs.existsSync(imagePath)) fs.unlinkSync(imagePath);
            user.profileImage = null;
            await user.save();
        }
        res.json({ message: 'Profile image deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.getPublicProfileImage = async (req, res) => {
    try {
        let user = await Admin.findById(req.params.id);
        if (!user) {
            user = await Vendor.findById(req.params.id);
        }

        if (!user || !user.profileImage) {
            return res.status(404).json({ message: 'Image not found' });
        }

        const imagePath = path.join(__dirname, '../../../', user.profileImage);
        if (fs.existsSync(imagePath)) {
            res.sendFile(imagePath);
        } else {
            res.status(404).json({ message: 'Image file not found' });
        }
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};
