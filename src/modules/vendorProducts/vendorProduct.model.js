const mongoose = require('mongoose');

const vendorProductSchema = new mongoose.Schema({
    name: { type: String, required: true },
    slug: { type: String, unique: true, required: true },
    description: String, // Rich Text

    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    categoryName: { type: String },
    subCategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subcategory' },
    subCategoryName: { type: String },
    brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand' },
    brandName: { type: String },
    unitId: { type: mongoose.Schema.Types.ObjectId, ref: 'Unit' },

    // Vendor reference
    vendorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Vendor',
        required: true
    },

    masterCategory: {
        type: String,
        enum: ['Grocery', 'Food'],
        default: 'Grocery'
    },

    productType: {
        type: String,
        enum: ['Single', 'Variant'],
        default: 'Single'
    },


    // Used ONLY for Single Product
    pricing: {
        mrp: { type: Number },
        sellingPrice: { type: Number },
        costPrice: { type: Number },
        taxId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tax' },
        discountType: { type: String, enum: ['Fixed', 'Percentage'], default: 'Fixed' },
        discountValue: { type: Number, default: 0 },
        quantity: { type: Number, default: 0 },
        sku: { type: String, sparse: true },
        minStock: { type: Number, default: 0 }
    },

    images: {
        thumbnail: { type: String },
        gallery: [String]
    },

    status: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false },
    tenantId: { type: mongoose.Schema.Types.ObjectId },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' }
}, {
    timestamps: true
});

vendorProductSchema.pre('validate', function () {
    if (this.name && !this.slug) {
        this.slug = this.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
    }
});

vendorProductSchema.pre(['find', 'findOne'], function () {
    this.where({ isDeleted: false });
});

module.exports = mongoose.model('VendorProduct', vendorProductSchema);
