const mongoose = require("mongoose");

const vendorSchema = new mongoose.Schema(
    {
        // =============================
        // BASIC DETAILS
        // =============================
        vendorCode: {
            type: String,
            unique: true, // Auto-generated e.g. VND-2025-26-001
        },

        password: {
            type: String,
            required: true
        },

        roleId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Role'
        },

        businessName: {
            type: String,
            trim: true,
        },

        serviceType: {
            type: String,
            enum: ['Grocery', 'Food', 'Both', ''],
            default: '',
        },

        ownerName: {
            type: String,
            trim: true,
        },

        email: {
            type: String,
            lowercase: true,
        },

        countryCode: {
            type: String,
            default: "+91",
        },
        phone: {
            type: String,
        },

        alternateCountryCode: {
            type: String,
            default: "+91",
        },
        alternatePhone: String,

        ownerAddress: String,

        profileImage: String,

        status: {
            type: String,
            enum: [
                "draft",
                "submitted",
                "under_review",
                "approved",
                "active",
                "rejected",
                "suspended",
                ""
            ],
            default: "draft",
        },

        // =============================
        // BUSINESS DETAILS
        // =============================
        businessDetails: {
            businessType: {
                type: String,
                enum: ["individual", "partnership", "pvt_ltd", "llp", ""],
            },
            registrationNumber: String,
            gstNumber: String,
            fssaiNumber: String,
            panNumber: String,
            yearsInBusiness: Number,
            description: String,
        },

        // =============================
        // ADDRESS DETAILS
        // =============================
        address: {
            addressLine1: String,
            addressLine2: String,
            city: String,
            state: String,
            country: String,
            pincode: String,

            location: {
                type: {
                    type: String,
                    enum: ['Point'],
                    default: 'Point'
                },
                coordinates: {
                    type: [Number],
                    default: [0, 0] // Default to 0,0 to prevent 2dsphere index extraction errors
                }
            },
        },

        // =============================
        // BANK DETAILS
        // =============================
        bankDetails: {
            accountHolderName: String,
            bankName: String,
            accountNumber: String,
            ifscCode: String,
            branchName: String,
        },

        // =============================
        // DOCUMENTS
        // =============================
        documents: {
            gstCertificate: String,
            fssaiLicense: String,
            panCard: String,
            registrationCertificate: String,
            addressProof: String,
            vendorAgreement: String,
        },
        customDocuments: [{
            type: { type: String },
            number: { type: String },
            fileUrl: { type: String }
        }],

        // =============================
        // STORE CONFIGURATION
        // =============================
        isKycDone: {
            type: Boolean,
            default: false,
        },
        razorpayContactId: String,
        razorpayFundAccountId: String,
        
        storeSettings: {
            commissionPercentage: {
                type: Number,
                default: 0,
            },

            minimumOrderAmount: Number,
            deliveryRadiusKm: Number,

            deliveryTime: {
                type: String,
                enum: ["same_day", "next_day", "custom", ""],
            },

            selfDeliveryAvailable: {
                type: Boolean,
                default: false,
            },

            platformDeliveryAvailable: {
                type: Boolean,
                default: true,
            },

            codAvailable: {
                type: Boolean,
                default: true,
            },

            returnsAccepted: {
                type: Boolean,
                default: false,
            },
        },

        // =============================
        // SOFT DELETE
        // =============================
        isDeleted: {
            type: Boolean,
            default: false,
        },
    },
    {
        timestamps: true,
    }
);

// =============================
// INDEXES
// =============================

// Geo index for delivery radius search
vendorSchema.index({ "address.location": "2dsphere" });

// Export model
module.exports = mongoose.model("Vendor", vendorSchema);
