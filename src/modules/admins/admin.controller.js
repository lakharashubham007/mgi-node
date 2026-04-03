const Admin = require('./admin.model');
const bcrypt = require('bcryptjs');

exports.createAdmin = async (req, res) => {
    try {
        const { name, email, password, roleId } = req.body;

        const existingAdmin = await Admin.findOne({ email });
        if (existingAdmin) {
            return res.status(400).json({ message: 'Email already exists' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const admin = await Admin.create({
            name,
            email,
            password: hashedPassword,
            roleId,
            createdBy: req.user._id
        });

        res.status(201).json({ message: 'Admin created successfully', admin });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.getAdmins = async (req, res) => {
    try {
        const { page = 1, limit = 10, search = '' } = req.query;
        const pageNum = parseInt(page);
        const limitNum = parseInt(limit);

        const filter = { isDeleted: false };
        if (search) {
            filter.$or = [
                { name: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
            ];
        }

        const total = await Admin.countDocuments(filter);
        const admins = await Admin.find(filter)
            .populate('roleId', 'name')
            .sort({ createdAt: -1 })
            .skip((pageNum - 1) * limitNum)
            .limit(limitNum);

        res.json({
            success: true,
            data: admins,
            total,
            page: pageNum,
            totalPages: Math.ceil(total / limitNum),
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.getAdminById = async (req, res) => {
    try {
        const admin = await Admin.findById(req.params.id).populate('roleId', 'name');
        if (!admin) return res.status(404).json({ message: 'Admin not found' });
        res.json({ success: true, data: admin });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};


exports.updateAdmin = async (req, res) => {
    try {
        const { name, email, roleId, status } = req.body;
        const admin = await Admin.findByIdAndUpdate(
            req.params.id,
            { name, email, roleId, status, updatedBy: req.user._id },
            { new: true }
        );

        if (!admin) return res.status(404).json({ message: 'Admin not found' });
        res.json(admin);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.deleteAdmin = async (req, res) => {
    try {
        if (req.params.id === req.user._id.toString()) {
            return res.status(400).json({ message: 'You cannot delete your own account' });
        }
        const admin = await Admin.findByIdAndUpdate(req.params.id, { isDeleted: true });
        if (!admin) return res.status(404).json({ message: 'Admin not found' });
        res.json({ message: 'Admin deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};
