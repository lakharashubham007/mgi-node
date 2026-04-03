const Vendor = require('./vendor.model');
const bcrypt = require('bcryptjs');
const Razorpay = require('razorpay');

const ApiError = require('../../utils/ApiError');

const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_SLWE0S1jEZmoga',
    key_secret: process.env.RAZORPAY_KEY_SECRET || 'lwwf9lUvG4AVfSpgprKZozKg',
});

// Helper to generate the next vendor sequence like VND-2025-26-001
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

    // FY string format: 2025-26
    const fyPart = `${startYear}-${endYear.toString().slice(-2)}`;

    // Find the latest vendor in this FY series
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

// Parse JSON payload fields from FormData
const parseVendorPayload = (reqBody) => {
    const fieldsToParse = ['businessDetails', 'address', 'bankDetails', 'storeSettings'];
    fieldsToParse.forEach(field => {
        if (typeof reqBody[field] === 'string') {
            try {
                reqBody[field] = JSON.parse(reqBody[field]);
            } catch (e) {
                console.error(`Failed to parse ${field}:`, e);
            }
        }
    });
    return reqBody;
};

// Create a new vendor
exports.createVendor = async (req, res, next) => {
    try {
        const { email } = req.body;

        // Check if vendor email already exists (only if email is provided)
        if (email) {
            const existingVendor = await Vendor.findOne({ email });
            if (existingVendor) {
                throw new ApiError(400, 'Vendor with this email already exists');
            }
        }

        // Parse nested JSON strings from FormData
        req.body = parseVendorPayload(req.body);

        if (req.body.password) {
            req.body.password = await bcrypt.hash(req.body.password, 10);
        }

        // Generate the auto-increment Vendor Code
        req.body.vendorCode = await generateVendorCode();

        // Handle File Uploads from multer.any() array
        if (req.files && req.files.length > 0) {
            req.body.documents = req.body.documents || {};
            req.body.customDocuments = req.body.customDocuments || [];

            const docFields = ['gstCertificate', 'fssaiLicense', 'panCard', 'registrationCertificate', 'addressProof', 'vendorAgreement'];

            req.files.forEach(file => {
                const fieldName = file.fieldname;

                if (fieldName === 'profileImage') {
                    req.body.profileImage = file.path;
                } else if (docFields.includes(fieldName)) {
                    req.body.documents[fieldName] = file.path;
                } else if (fieldName.startsWith('customDocuments[')) {
                    // Extract index from field name like: customDocuments[0][file]
                    const match = fieldName.match(/customDocuments\[(\d+)\]\[file\]/);
                    if (match && match[1]) {
                        const index = parseInt(match[1]);
                        if (!req.body.customDocuments[index]) {
                            req.body.customDocuments[index] = {};
                        }
                        req.body.customDocuments[index].fileUrl = file.path;
                    }
                }
            });

            // Clean up any empty indices in customDocuments
            req.body.customDocuments = req.body.customDocuments.filter(doc => doc != null);
        }

        const newVendor = new Vendor(req.body);
        const savedVendor = await newVendor.save();

        res.status(201).json({
            success: true,
            message: 'Vendor created successfully',
            data: savedVendor
        });
    } catch (error) {
        next(error);
    }
};

// Get all vendors (admin) — with pagination + search
exports.getAllVendors = async (req, res, next) => {
    try {
        const { page = 1, limit = 15, search = '', status = '' } = req.query;
        const pageNum = parseInt(page);
        const limitNum = parseInt(limit);

        const filter = {};
        if (status) filter.status = status;
        if (search) {
            filter.$or = [
                { businessName: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
                { vendorCode: { $regex: search, $options: 'i' } },
                { ownerName: { $regex: search, $options: 'i' } },
            ];
        }

        const total = await Vendor.countDocuments(filter);
        const vendors = await Vendor.find(filter)
            .sort({ createdAt: -1 })
            .skip((pageNum - 1) * limitNum)
            .limit(limitNum);

        res.status(200).json({
            success: true,
            data: vendors,
            total,
            page: pageNum,
            totalPages: Math.ceil(total / limitNum),
            hasMore: pageNum < Math.ceil(total / limitNum),
        });
    } catch (error) {
        next(error);
    }
};


// Get single vendor by ID
exports.getVendorById = async (req, res, next) => {
    try {
        const { id } = req.params;
        const vendor = await Vendor.findById(id);

        if (!vendor) {
            throw new ApiError(404, 'Vendor not found');
        }

        res.status(200).json({
            success: true,
            data: vendor
        });
    } catch (error) {
        next(error);
    }
};

// Get self vendor (for vendor portal)
exports.getSelfVendor = async (req, res, next) => {
    try {
        if (req.user.userType !== 'vendor') {
            throw new ApiError(403, 'Access denied, vendors only');
        }
        console.log(req.user);

        const vendor = await Vendor.findById(req.user._id);
        if (!vendor) throw new ApiError(404, 'Vendor profile not found');

        res.status(200).json({ success: true, data: vendor });
    } catch (error) {
        next(error);
    }
};

// Update self vendor (for vendor portal)
exports.updateSelfVendor = async (req, res, next) => {
    try {
        if (req.user.userType !== 'vendor') {
            throw new ApiError(403, 'Access denied, vendors only');
        }

        // Prevent vendors from assigning themselves arbitrary email, status, or roles
        delete req.body.email;
        delete req.body.status;
        delete req.body.roleId;

        req.body = parseVendorPayload(req.body);

        let vendor = await Vendor.findById(req.user._id);
        if (!vendor) throw new ApiError(404, 'Vendor not found');

        if (req.body.password) {
            req.body.password = await bcrypt.hash(req.body.password, 10);
        } else {
            delete req.body.password;
        }

        if (req.files && req.files.length > 0) {
            req.body.documents = vendor.documents || {};
            req.body.customDocuments = req.body.customDocuments || vendor.customDocuments || [];

            const docFields = ['gstCertificate', 'fssaiLicense', 'panCard', 'registrationCertificate', 'addressProof', 'vendorAgreement'];

            req.files.forEach(file => {
                const fieldName = file.fieldname;

                if (fieldName === 'profileImage') {
                    req.body.profileImage = file.path;
                } else if (docFields.includes(fieldName)) {
                    req.body.documents[fieldName] = file.path;
                } else if (fieldName.startsWith('customDocuments[')) {
                    const match = fieldName.match(/customDocuments\[(\d+)\]\[file\]/);
                    if (match && match[1]) {
                        const index = parseInt(match[1]);
                        if (!req.body.customDocuments[index]) {
                            req.body.customDocuments[index] = {};
                        }
                        req.body.customDocuments[index].fileUrl = file.path;
                    }
                }
            });
            req.body.customDocuments = req.body.customDocuments.filter(doc => doc != null);
        }

        const updatedVendor = await Vendor.findByIdAndUpdate(req.user._id, req.body, {
            new: true,
            runValidators: true
        });

        res.status(200).json({
            success: true,
            message: 'Your profile has been updated successfully',
            data: updatedVendor
        });
    } catch (error) {
        next(error);
    }
};

// Verify KYC - Create Razorpay Contact & Fund Account
exports.verifyKYC = async (req, res, next) => {
    try {
        if (req.user.userType !== 'vendor') {
            throw new ApiError(403, 'Access denied, vendors only');
        }

        const vendor = await Vendor.findById(req.user._id);
        if (!vendor) throw new ApiError(404, 'Vendor not found');

        let { accountHolderName, bankName, accountNumber, ifscCode, branchName } = req.body;

        // Sanitize inputs
        accountHolderName = accountHolderName?.trim();
        bankName = bankName?.trim();
        accountNumber = accountNumber?.trim();
        ifscCode = ifscCode?.trim()?.toUpperCase();
        branchName = branchName?.trim();

        if (!accountHolderName || !accountNumber || !ifscCode) {
            throw new ApiError(400, 'Account Name, Account Number, and IFSC Code are required for KYC.');
        }

        let contactId = vendor.razorpayContactId;

        // 1. Create or Fetch Razorpay Contact
        if (!contactId) {
            const contactPayload = {
                name: vendor.ownerName || vendor.businessName || accountHolderName,
                email: vendor.email,
                contact: vendor.phone || vendor.alternatePhone,
                type: "vendor",
                reference_id: vendor._id.toString()
            };

            const contact = await razorpay.api.post({
                url: '/contacts',
                data: contactPayload
            });
            contactId = contact.id;
        }

        // 2. Create Razorpay Fund Account
        const fundAccountPayload = {
            contact_id: contactId,
            account_type: "bank_account",
            bank_account: {
                name: accountHolderName,
                ifsc: ifscCode,
                account_number: accountNumber
            }
        };

        const fundAccount = await razorpay.fundAccount.create(fundAccountPayload);

        // 3. Update Vendor Database
        vendor.isKycDone = true;
        vendor.razorpayContactId = contactId;
        vendor.razorpayFundAccountId = fundAccount.id;
        vendor.bankDetails = {
            accountHolderName,
            bankName,
            accountNumber,
            ifscCode,
            branchName
        };

        await vendor.save();

        res.status(200).json({
            success: true,
            message: 'Banking Matrix verified and KYC completed successfully!',
            data: vendor
        });

    } catch (error) {
        console.error("Razorpay KYC Detailed Error:", JSON.stringify(error, null, 2));
        
        const description = error?.error?.description || error?.message || 'Failed to verify bank details with Razorpay.';
        next(new ApiError(500, description));
    }
};

// Update vendor
exports.updateVendor = async (req, res, next) => {
    try {
        const { id } = req.params;

        // Check if email is being updated to an existing one
        if (req.body.email) {
            const existingVendor = await Vendor.findOne({ email: req.body.email, _id: { $ne: id } });
            if (existingVendor) {
                throw new ApiError(400, 'Email is already in use by another vendor');
            }
        }

        // Parse nested JSON strings from FormData
        req.body = parseVendorPayload(req.body);

        if (req.body.password) {
            req.body.password = await bcrypt.hash(req.body.password, 10);
        } else {
            delete req.body.password; // Don't blank out password if empty
        }

        // Handle File Uploads from multer.any() array
        if (req.files && req.files.length > 0) {
            const docFields = ['gstCertificate', 'fssaiLicense', 'panCard', 'registrationCertificate', 'addressProof', 'vendorAgreement'];

            req.files.forEach(file => {
                const fieldName = file.fieldname;

                if (fieldName === 'profileImage') {
                    req.body.profileImage = file.path;
                } else if (docFields.includes(fieldName)) {
                    // Update specific document fields without overwriting everything else
                    req.body[`documents.${fieldName}`] = file.path;
                } else if (fieldName.startsWith('customDocuments[')) {
                    // Handle dynamic custom documents
                    const match = fieldName.match(/customDocuments\[(\d+)\]\[file\]/);
                    if (match && match[1]) {
                        const index = parseInt(match[1]);
                        req.body.customDocuments = req.body.customDocuments || [];
                        if (!req.body.customDocuments[index]) {
                            req.body.customDocuments[index] = {};
                        }
                        req.body.customDocuments[index].fileUrl = file.path;
                    }
                }
            });

            // Clean up customDocuments array if present in body but has holes
            if (Array.isArray(req.body.customDocuments)) {
                req.body.customDocuments = req.body.customDocuments.filter(doc => doc != null);
            }
        }

        const updatedVendor = await Vendor.findByIdAndUpdate(
            id,
            { $set: req.body },
            { new: true, runValidators: true }
        );

        if (!updatedVendor) {
            throw new ApiError(404, 'Vendor not found');
        }

        res.status(200).json({
            success: true,
            message: 'Vendor updated successfully',
            data: updatedVendor
        });
    } catch (error) {
        next(error);
    }
};

// Update vendor status only
exports.updateVendorStatus = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        const updatedVendor = await Vendor.findByIdAndUpdate(
            id,
            { status },
            { new: true }
        );

        if (!updatedVendor) {
            throw new ApiError(404, 'Vendor not found');
        }

        res.status(200).json({
            success: true,
            message: 'Vendor status updated successfully',
            data: updatedVendor
        });
    } catch (error) {
        next(error);
    }
};

// Delete vendor
exports.deleteVendor = async (req, res, next) => {
    try {
        const { id } = req.params;
        const deletedVendor = await Vendor.findByIdAndDelete(id);

        if (!deletedVendor) {
            throw new ApiError(404, 'Vendor not found');
        }

        res.status(200).json({
            success: true,
            message: 'Vendor deleted successfully',
            data: deletedVendor
        });
    } catch (error) {
        next(error);
    }
};
