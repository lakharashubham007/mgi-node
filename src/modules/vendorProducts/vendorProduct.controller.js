const Product = require('../products/product.model');
const ProductVariant = require('../products/productVariant.model');
const VendorProduct = require('./vendorProduct.model');
const VendorProductVariant = require('./vendorProductVariant.model');
const Category = require('../categories/category.model');
const Subcategory = require('../subcategories/subcategory.model');
const Brand = require('../brands/brand.model');
const mongoose = require('mongoose');

exports.bulkCloneProducts = async (req, res) => {
    try {
        const { productIds } = req.body;

        const vendorId = req.body.vendorId || (req.user ? req.user._id : null);
        const adminId = req.user ? req.user._id : null;

        if (!productIds || !Array.isArray(productIds) || productIds.length === 0) {
            return res.status(400).json({ success: false, message: 'Please provide an array of productIds' });
        }

        if (!vendorId) {
            return res.status(400).json({ success: false, message: 'Vendor context is missing' });
        }

        // Define suffix for uniqueness
        const vendorSuffix = vendorId.toString().substring(18);

        // Fetch Base Products
        const baseProducts = await Product.find({ _id: { $in: productIds } }).lean();
        if (baseProducts.length === 0) {
            return res.status(404).json({ success: false, message: 'No valid products found to clone' });
        }

        // Expected slugs for the new vendor products
        const expectedSlugs = baseProducts.map(p => `${p.slug}-${vendorSuffix}`);

        // Check if any of these already exist in the vendor's inventory
        const existingVendorProducts = await VendorProduct.find({
            vendorId: vendorId,
            slug: { $in: expectedSlugs }
        }).select('slug').lean();

        const existingSlugs = new Set(existingVendorProducts.map(p => p.slug));

        // Filter out base products that have already been cloned
        const productsToClone = baseProducts.filter(p => {
            const potentialSlug = `${p.slug}-${vendorSuffix}`;
            return !existingSlugs.has(potentialSlug);
        });

        // If all selected products were already cloned
        if (productsToClone.length === 0) {
            return res.status(200).json({
                success: true,
                message: `All ${productIds.length} selected products were already in your inventory. None added.`,
                clonedCount: 0,
                duplicateCount: productIds.length,
                skippedCount: productIds.length
            });
        }

        // Fetch Base Variants only for products we are ACTUALLY cloning
        const cloningProductIds = productsToClone.map(p => p._id);
        const baseVariants = await ProductVariant.find({ productId: { $in: cloningProductIds } }).lean();

        // Prepare arrays for bulk insertion
        const vendorProductsToInsert = [];
        const vendorVariantsToInsert = [];

        // Map oldProductId to newVendorProductId to link variants
        const productIdMapping = {};

        productsToClone.forEach(baseProduct => {
            const newVendorProductId = new mongoose.Types.ObjectId();
            productIdMapping[baseProduct._id.toString()] = newVendorProductId;

            const vendorProduct = {
                ...baseProduct,
                _id: newVendorProductId,
                vendorId: vendorId,
                // Make slug unique by appending vendorId suffix
                slug: `${baseProduct.slug}-${vendorSuffix}`,
                createdAt: new Date(),
                updatedAt: new Date(),
                createdBy: adminId,
                updatedBy: adminId
            };

            // Remove fields that should not be cloned directly or might conflict
            delete vendorProduct.__v;
            delete vendorProduct.ownerType;
            delete vendorProduct.ownerId; // in replace of vendorId now

            vendorProductsToInsert.push(vendorProduct);
        });

        baseVariants.forEach(baseVariant => {
            const newProductId = productIdMapping[baseVariant.productId.toString()];
            if (newProductId) {
                const vendorVariant = {
                    ...baseVariant,
                    _id: new mongoose.Types.ObjectId(),
                    productId: newProductId,
                    // Make SKU unique by appending suffix
                    sku: `${baseVariant.sku}-${vendorSuffix}`,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    createdBy: adminId,
                    updatedBy: adminId
                };

                delete vendorVariant.__v;

                vendorVariantsToInsert.push(vendorVariant);
            }
        });

        // Use transaction for safe bulk insert if possible, or just insertMany
        await VendorProduct.insertMany(vendorProductsToInsert);
        if (vendorVariantsToInsert.length > 0) {
            await VendorProductVariant.insertMany(vendorVariantsToInsert);
        }

        const skippedCount = productIds.length - productsToClone.length;
        let message = `Successfully added ${productsToClone.length} products to your inventory.`;
        if (skippedCount > 0) {
            message += ` (${skippedCount} duplicates skipped)`;
        }

        res.status(201).json({
            success: true,
            message: message,
            clonedProductsCount: productsToClone.length,
            clonedVariantsCount: vendorVariantsToInsert.length,
            duplicateCount: skippedCount,
            skippedCount: skippedCount
        });

    } catch (error) {
        console.error('Error in bulk clone products:', error);

        // Check for duplicate key errors which usually imply they already cloned it
        if (error.code === 11000) {
            return res.status(400).json({ success: false, message: 'A duplicated slug or SKU prevented the cloning process.' });
        }

        res.status(500).json({ success: false, message: error.message || 'Server error while cloning products', stack: error.stack });
    }
};

exports.getVendorProducts = async (req, res) => {
    try {
        const { categoryId, subcategoryId, brandId, productType, status, search, page = 1, limit = 10 } = req.query;

        // Force vendorId based on logged in user or query (if admin)
        const vendorId = req.user?.userType === 'admin' ? (req.query.vendorId || req.user._id) : req.user._id;

        const query = { isDeleted: false, vendorId: vendorId };

        if (categoryId) query.categoryId = categoryId;
        if (subcategoryId) query.subCategoryId = subcategoryId;
        if (brandId) query.brandId = brandId;
        if (productType) query.productType = productType;
        if (status !== undefined && status !== '') query.status = status === 'true';
        if (search) {
            query.$or = [
                { name: new RegExp(search, 'i') },
                { slug: new RegExp(search, 'i') },
                { 'pricing.sku': new RegExp(search, 'i') }
            ];
        }

        if (req.query.masterCategory) {
            query.masterCategory = req.query.masterCategory;
        }

        const skip = (page - 1) * limit;

        const products = await VendorProduct.find(query)
            .populate('categoryId', 'name')
            .populate('subCategoryId', 'name')
            .populate('brandId', 'name')
            .populate('unitId', 'name')
            .populate('pricing.taxId', 'name')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit))
            .lean();

        // Fetch and attach variants for products that have them
        const variantProducts = products.filter(p => p.productType === 'Variant');
        if (variantProducts.length > 0) {
            const productIds = variantProducts.map(p => p._id);
            const allVariants = await VendorProductVariant.find({ productId: { $in: productIds }, isDeleted: false })
                .populate('attributes.variantTypeId', 'name type')
                .populate('attributes.valueId', 'name colorCode')
                .populate('unitId', 'name')
                .lean();

            products.forEach(product => {
                if (product.productType === 'Variant') {
                    product.variants = allVariants.filter(v => v.productId.toString() === product._id.toString());
                }
            });
        }

        const total = await VendorProduct.countDocuments(query);

        res.json({
            success: true,
            products,
            pagination: {
                total,
                page: parseInt(page),
                limit: parseInt(limit),
                pages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
const generateSKU = (name) => {
    const prefix = name ? name.substring(0, 3).toUpperCase() : 'SKU';
    const timestamp = Date.now().toString().slice(-4);
    const randomStr = Math.random().toString(36).substring(2, 5).toUpperCase();
    return `${prefix}-${timestamp}-${randomStr}`;
};

exports.getVendorProductById = async (req, res) => {
    try {
        const vendorId = req.user?.userType === 'admin' ? (req.query.vendorId || req.user._id) : req.user._id;

        const product = await VendorProduct.findOne({ _id: req.params.id, vendorId: vendorId, isDeleted: false })
            .populate('categoryId')
            .populate('subCategoryId')
            .populate('brandId')
            .populate('unitId')
            .populate('pricing.taxId')
            .lean();

        if (!product) return res.status(404).json({ success: false, message: 'Vendor product not found' });

        if (product.productType === 'Variant') {
            const variants = await VendorProductVariant.find({ productId: product._id, isDeleted: false })
                .populate('pricing.taxId')
                .populate('attributes.variantTypeId')
                .populate('attributes.valueId', 'name colorCode')
                .populate('unitId')
                .lean();

            product.variants = variants;
        }

        res.json({ success: true, product });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.updateVendorProduct = async (req, res) => {
    try {
        const productData = { ...req.body };
        const vendorId = req.user?.userType === 'admin' ? (req.query.vendorId || req.user._id) : req.user._id;

        const existingProduct = await VendorProduct.findOne({ _id: req.params.id, vendorId: vendorId });
        if (!existingProduct) return res.status(404).json({ success: false, message: 'Vendor product not found' });

        // Handle images
        if (req.files) {
            const newImages = { ...existingProduct.images };
            if (req.files.image) {
                newImages.thumbnail = req.files.image[0].path;
            }
            if (req.files.images) {
                const gallery = req.files.images.map(file => file.path);
                newImages.gallery = [...(newImages.gallery || []), ...gallery];
            }
            productData.images = newImages;
        }

        if (req.body.removeGalleryImage) {
            const currentImages = productData.images || existingProduct.images;
            currentImages.gallery = currentImages.gallery.filter(img => img !== req.body.removeGalleryImage);
            productData.images = currentImages;
        }

        // Parse JSON fields
        ['pricing', 'variants'].forEach(field => {
            if (typeof productData[field] === 'string') {
                try {
                    productData[field] = JSON.parse(productData[field]);
                } catch (e) {
                    console.error(`Error parsing ${field}:`, e);
                }
            }
        });

        // Convert string "null" or "" to actual null to clear references in Mongoose
        ['categoryId', 'subCategoryId', 'brandId', 'unitId'].forEach(key => {
            if (productData[key] === 'null' || productData[key] === '') {
                productData[key] = null;
            }
        });

        // Fetch names for denormalization
        if (productData.categoryId) {
            const cat = await Category.findById(productData.categoryId).select('name');
            if (cat) productData.categoryName = cat.name;
        } else if (productData.categoryId === null) {
            productData.categoryName = null;
        }
        if (productData.subCategoryId) {
            const sub = await Subcategory.findById(productData.subCategoryId).select('name');
            if (sub) productData.subCategoryName = sub.name;
        } else if (productData.subCategoryId === null) {
            productData.subCategoryName = null;
        }
        if (productData.brandId) {
            const brand = await Brand.findById(productData.brandId).select('name');
            if (brand) productData.brandName = brand.name;
        } else if (productData.brandId === null) {
            productData.brandName = null;
        }

        const product = await VendorProduct.findByIdAndUpdate(req.params.id,
            { ...productData, updatedBy: req.user?._id },
            { new: true }
        );

        // Sync Variants
        if (productData.productType === 'Variant' && Array.isArray(productData.variants)) {
            const incomingIds = productData.variants.filter(v => v._id).map(v => v._id);

            await VendorProductVariant.updateMany(
                { productId: product._id, _id: { $nin: incomingIds } },
                { $set: { isDeleted: true } }
            );

            for (const v of productData.variants) {
                const variantData = {
                    productId: product._id,
                    sku: v.sku || generateSKU(`${productData.name}-${v.variantValues?.[0]?.valueName || 'VAR'}`),
                    attributes: v.variantValues.map(attr => ({
                        variantTypeId: attr.variantTypeId,
                        valueId: attr.valueId
                    })),
                    pricing: {
                        mrp: Number(v.mrp) || 0,
                        sellingPrice: Number(v.sellingPrice) || Number(v.price) || 0,
                        costPrice: Number(v.costPrice) || 0,
                        taxId: v.taxId || null,
                        discountType: v.discountType || 'Fixed',
                        discountValue: Number(v.discountValue) || 0
                    },
                    unitId: v.unitId || null,
                    inventory: {
                        quantity: Number(v.quantity) || 0,
                        minStock: Number(v.minStock) || 0
                    },
                    updatedBy: req.user?._id,
                    isDeleted: false
                };

                if (v._id) {
                    const updateData = { ...variantData };
                    delete updateData.sku;
                    await VendorProductVariant.findByIdAndUpdate(v._id, updateData);
                } else {
                    variantData.createdBy = existingProduct.createdBy;
                    await VendorProductVariant.create(variantData);
                }
            }
        }

        res.json({ success: true, message: 'Vendor Product updated successfully', product });
    } catch (error) {
        res.status(400).json({ success: false, message: error.message });
    }
};

/**
 * Soft-delete a vendor product from the vendor's own inventory.
 * ONLY marks isDeleted=true on VendorProduct + VendorProductVariant.
 * The master Product table is NEVER touched.
 */
exports.deleteVendorProduct = async (req, res) => {
    try {
        const vendorId = req.user?.userType === 'admin'
            ? (req.query.vendorId || req.user._id)
            : req.user._id;

        // Only allow deletion of own products
        const product = await VendorProduct.findOne({
            _id: req.params.id,
            vendorId: vendorId,
            isDeleted: false
        });

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found in your inventory'
            });
        }

        // Soft-delete the vendor product
        await VendorProduct.findByIdAndUpdate(req.params.id, { isDeleted: true });

        // Soft-delete all its variants too
        await VendorProductVariant.updateMany(
            { productId: req.params.id },
            { $set: { isDeleted: true } }
        );

        res.json({
            success: true,
            message: 'Product removed from your inventory successfully'
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

