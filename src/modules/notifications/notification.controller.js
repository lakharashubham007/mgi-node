const Notification = require('./notification.model');

exports.getCustomerNotifications = async (req, res) => {
    try {
        const notifications = await Notification.find({
            recipientId: req.customer._id,
            recipientType: 'Customer'
        }).sort({ createdAt: -1 }).limit(50);

        const unreadCount = await Notification.countDocuments({
            recipientId: req.customer._id,
            recipientType: 'Customer',
            isRead: false
        });

        res.json({ success: true, notifications, unreadCount });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.markAsRead = async (req, res) => {
    try {
        await Notification.updateMany(
            { recipientId: req.customer._id, recipientType: 'Customer', isRead: false },
            { $set: { isRead: true } }
        );
        res.json({ success: true, message: 'All notifications marked as read' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};
