const SidebarMenu = require('./sidebar.model');

exports.createSidebarMenu = async (req, res) => {
    try {
        const menu = await SidebarMenu.create(req.body);
        res.status(201).json(menu);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.getSidebarMenus = async (req, res) => {
    try {
        if (req.user?.userType === 'vendor') {
            const menus = await SidebarMenu.find({ userType: 'vendor' }).sort({ module_priority: 1, module_menu_priority: 1 });
            return res.json(menus);
        }

        const admin = await req.user.populate('roleId');
        if (!admin.roleId) {
            return res.json([]);
        }

        const menus = await SidebarMenu.find({
            _id: { $in: admin.roleId.sidebarMenuIds }
        }).sort({ module_priority: 1, module_menu_priority: 1 });

        res.json(menus);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.getAllSidebarMenus = async (req, res) => {
    try {
        const menus = await SidebarMenu.find().sort({ module_priority: 1, module_menu_priority: 1 });
        res.json(menus);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.updateSidebarMenu = async (req, res) => {
    try {
        const menu = await SidebarMenu.findByIdAndUpdate(req.params.id, req.body, { new: true });
        res.json(menu);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.deleteSidebarMenu = async (req, res) => {
    try {
        await SidebarMenu.findByIdAndDelete(req.params.id);
        res.json({ message: 'Menu item deleted' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};
