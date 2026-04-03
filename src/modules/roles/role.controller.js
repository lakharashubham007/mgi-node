const Role = require('./role.model');

exports.createRole = async (req, res) => {
    try {
        const role = await Role.create({ ...req.body, createdBy: req.user?._id });
        res.status(201).json(role);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
};

exports.getRoles = async (req, res) => {
    try {
        const roles = await Role.find()
            .populate('permissionIds')
            .populate('sidebarMenuIds');
        res.json(roles);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.getRoleById = async (req, res) => {
    try {
        const role = await Role.findById(req.params.id)
            .populate('permissionIds')
            .populate('sidebarMenuIds');
        if (!role) return res.status(404).json({ message: 'Role not found' });
        res.json(role);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.updateRole = async (req, res) => {
    try {
        const role = await Role.findByIdAndUpdate(req.params.id, req.body, { new: true });
        if (!role) return res.status(404).json({ message: 'Role not found' });
        res.json(role);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
};

exports.deleteRole = async (req, res) => {
    try {
        const role = await Role.findById(req.params.id);
        if (!role) return res.status(404).json({ message: 'Role not found' });

        if (role.isDefault) {
            return res.status(400).json({ message: 'Cannot delete default system roles' });
        }

        // Check if any Admins are currently assigned to this role
        const Admin = require('../admins/admin.model');
        const assignedAdmins = await Admin.countDocuments({ roleId: role._id, isDeleted: false });
        if (assignedAdmins > 0) {
            return res.status(400).json({ message: `Cannot delete role. It is assigned to ${assignedAdmins} active user(s).` });
        }

        await Role.findByIdAndDelete(req.params.id);
        res.json({ message: 'Role deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};
