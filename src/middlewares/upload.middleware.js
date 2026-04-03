const multer = require('multer');
const path = require('path');
const fs = require('fs');

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        let dest = 'uploads/';

        // Check if the request is for a vendor route (matches /vendors/self, /vendors/add-vendor, etc.)
        if (req.originalUrl && (req.originalUrl.includes('/vendor') || req.originalUrl.includes('/vendors'))) {
            dest += 'vendor/';
            if (file.fieldname === 'profileImage') {
                dest += 'profile/';
            } else {
                dest += 'business/';
            }
        } else {
            // Default routing
            if (file.fieldname === 'profileImage') {
                dest += 'profiles/';
            } else {
                dest += 'products/';
            }
        }

        // Ensure directory exists before saving
        if (!fs.existsSync(dest)) {
            fs.mkdirSync(dest, { recursive: true });
        }

        cb(null, dest);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const fileFilter = (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
        cb(null, true);
    } else {
        cb(new Error('Only images are allowed'), false);
    }
};

const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB
});

module.exports = upload;
