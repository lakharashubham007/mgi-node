const Category = require('../categories/category.model');
const SubCategory = require('../subcategories/subcategory.model');
const Brand = require('../brands/brand.model');
const Vendor = require('../vendors/vendor.model');
const VendorProduct = require('../vendorProducts/vendorProduct.model');
const VendorProductVariant = require('../vendorProducts/vendorProductVariant.model');
const VariantType = require('../variantTypes/variantType.model');
const VariantValue = require('../variantTypes/variantValue.model');

const unitAwareSort = (a, b) => {
    const parseValue = (str) => {
        if (!str) return { magnitude: 0, unit: '' };
        const match = str.toLowerCase().match(/^([\d.]+)\s*([a-z]+)$/);
        if (!match) return { magnitude: parseFloat(str) || 0, unit: '' };

        let magnitude = parseFloat(match[1]);
        const unit = match[2];

        const scales = {
            'kg': 1000, 'kilogram': 1000, 'kilograms': 1000,
            'g': 1, 'gram': 1, 'grams': 1,
            'mg': 0.001, 'milligram': 0.001,
            'l': 1000, 'liter': 1000, 'litre': 1000, 'liters': 1000,
            'ml': 1, 'milliliter': 1, 'millilitre': 1,
            'pcs': 1, 'pc': 1, 'unit': 1, 'units': 1
        };

        return { magnitude: magnitude * (scales[unit] || 1), unit };
    };

    const strA = a.label || '';
    const strB = b.label || '';

    const valA = parseValue(strA);
    const valB = parseValue(strB);

    if (valA.magnitude !== valB.magnitude) {
        return valA.magnitude - valB.magnitude;
    }
    return strA.localeCompare(strB, undefined, { numeric: true, sensitivity: 'base' });
};

// GET /website/categories
exports.getCategories = async (req, res) => {
    try {
        const { masterCategory } = req.query;
        const filter = { isDeleted: { $ne: true } };
        if (masterCategory) filter.masterCategory = masterCategory;
        const categories = await Category.find(filter).select('name image masterCategory').lean();
        res.json({ success: true, categories });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// GET /website/subcategories
exports.getSubcategories = async (req, res) => {
    try {
        const { categoryId, masterCategory } = req.query;
        const filter = { isDeleted: { $ne: true } };
        if (categoryId) filter.categoryId = categoryId;
        if (masterCategory) filter.masterCategory = masterCategory;
        const subcategories = await SubCategory.find(filter).populate('categoryId', 'name').lean();
        res.json({ success: true, subcategories });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// GET /website/brands
exports.getBrands = async (req, res) => {
    try {
        const { masterCategory } = req.query;
        const filter = { isDeleted: { $ne: true } };
        if (masterCategory) filter.masterCategory = masterCategory;
        const brands = await Brand.find(filter).select('name image masterCategory').lean();
        res.json({ success: true, brands });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// GET /website/vendors — all active vendors, sorted by distance if coords provided
exports.getVendors = async (req, res) => {
    try {
        const { lat, lng, page = 1, limit = 12, serviceType } = req.query;
        const pageNum = parseInt(page);
        const limitNum = parseInt(limit);
        const filter = { isDeleted: { $ne: true } };

        if (serviceType) {
            filter.$or = [
                { serviceType: serviceType },
                { serviceType: 'Both' },
                { serviceType: '' },
                { serviceType: { $exists: false } }
            ];
        }

        const total = await Vendor.countDocuments(filter);

        // Always fetch all active vendors (no geo restriction that would exclude anyone)
        // If location provided: fetch all, compute distances, sort, then paginate
        // If no location: fetch paginated directly from DB sorted by createdAt
        const hasLocation = lat && lng && lat !== 'null' && lng !== 'null' && lat !== 'undefined' && lng !== 'undefined';

        let vendors;
        if (hasLocation) {
            // Fetch ALL active vendors then sort by distance (ensures none are excluded)
            const allVendors = await Vendor.find(filter)
                //change vansh=>
                // .select('businessName ownerName address phone profileImage storeSettings vendorCode')
                .select('businessName ownerName address phone profileImage storeSettings vendorCode serviceType')
                //=>
                .lean();

            // Compute distance for each vendor
            vendors = allVendors.map(v => {
                let distance = null;
                const coords = v.address?.location?.coordinates;
                // coords are [lng, lat]
                if (coords && coords.length === 2 && coords[0] && coords[1] && lat && lng) {
                    const [vLng, vLat] = coords;
                    const R = 6371; // km
                    const dLat = ((parseFloat(lat) - vLat) * Math.PI) / 180;
                    const dLng = ((parseFloat(lng) - vLng) * Math.PI) / 180;
                    const a = Math.sin(dLat / 2) ** 2 + 
                              Math.cos(vLat * Math.PI / 180) * 
                              Math.cos(parseFloat(lat) * Math.PI / 180) * 
                              Math.sin(dLng / 2) ** 2;
                    distance = +(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2);
                }
                return { ...v, distance };
            }).sort((a, b) => {
                if (a.distance === null) return 1;
                if (b.distance === null) return -1;
                return a.distance - b.distance;
            });

            // Apply pagination after sorting
            vendors = vendors.slice((pageNum - 1) * limitNum, pageNum * limitNum);
        } else {
            vendors = await Vendor.find(filter)
                //change vansh=>
                // .select('businessName ownerName address phone profileImage storeSettings vendorCode')
                .select('businessName ownerName address phone profileImage storeSettings vendorCode serviceType')
                //=>
                .sort({ createdAt: -1 })
                .skip((pageNum - 1) * limitNum)
                .limit(limitNum)
                .lean();
        }

        const totalPages = Math.ceil(total / limitNum);
        const hasMore = pageNum < totalPages;

        res.json({ success: true, vendors, total, page: pageNum, totalPages, hasMore });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};


// GET /website/home-products
exports.getHomeProducts = async (req, res) => {
    try {
        const { lat, lng, radius = 3, masterCategory = 'Grocery', limit = 30 } = req.query;
        let nearbyVendorIds = [];
        let otherVendorIds = [];

        // Helper to calculate exact distance in KM
        const calculateDistance = (vendorCoords) => {
            if (!lat || !lng || lat === 'null' || lng === 'null' || !vendorCoords || vendorCoords.length !== 2) return null;
            const [vLng, vLat] = vendorCoords;
            const R = 6371;
            const dLat = ((parseFloat(lat) - vLat) * Math.PI) / 180;
            const dLng = ((parseFloat(lng) - vLng) * Math.PI) / 180;
            const a = Math.sin(dLat / 2) ** 2 + Math.cos(vLat * Math.PI / 180) * Math.cos(parseFloat(lat) * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
            return +(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1);
        };

        if (lat && lng && lat !== 'null' && lng !== 'null' && lat !== 'undefined') {
            const allVendors = await Vendor.find({
                isDeleted: { $ne: true }
            }).select('_id address.location.coordinates').lean();

            allVendors.forEach(v => {
                v.distance = calculateDistance(v.address?.location?.coordinates);
            });
            allVendors.sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999));

            const radiusNum = parseFloat(radius);
            nearbyVendorIds = allVendors.filter(v => v.distance !== null && v.distance <= radiusNum).map(v => v._id);
            otherVendorIds = allVendors.filter(v => v.distance === null || v.distance > radiusNum).map(v => v._id);
        } else {
            // If No Location, treat all vendors as "other"
            otherVendorIds = await Vendor.find({
                isDeleted: { $ne: true }
            }).distinct('_id');
        }

        // Fetch populated products directly without deduplicating by name
        const nearbyPromise = VendorProduct.find({
            vendorId: { $in: nearbyVendorIds },
            status: true,
            isDeleted: false,
            masterCategory
        })
            .limit(limit)
            //change vansh=>
            // .populate('vendorId', 'businessName ownerName address profileImage location vendorCode')
            .populate('vendorId', 'businessName ownerName address profileImage location vendorCode serviceType')
            //=>
            .populate('categoryId', 'name')
            .populate('brandId', 'name')
            .lean();

        const closestOtherVendorIds = otherVendorIds.slice(0, 15);
        const otherPromise = VendorProduct.find({
            vendorId: { $in: closestOtherVendorIds },
            status: true,
            isDeleted: false,
            masterCategory
        })
            .limit(limit * 2)
            //change vansh=>
            // .populate('vendorId', 'businessName ownerName address profileImage location vendorCode')
            .populate('vendorId', 'businessName ownerName address profileImage location vendorCode serviceType')
            //=>
            .populate('categoryId', 'name')
            .populate('brandId', 'name')
            .lean();

        const [nearbyRes, otherRes] = await Promise.all([nearbyPromise, otherPromise]);
        let nearbyProducts = nearbyRes || [];
        let otherProducts = otherRes || [];

        console.log('--- getHomeProducts TRIGGERED ---');
        console.log('Nearby products count:', nearbyProducts.length);
        console.log('Other products count:', otherProducts.length);

        const debugLog = [];

        // Combine all products
        let allProducts = [...nearbyProducts, ...otherProducts];

        // Attach distances to all products
        allProducts.forEach(p => {
            if (p.vendorId && p.vendorId.address?.location?.coordinates) {
                p.distance = calculateDistance(p.vendorId.address.location.coordinates);
            } else {
                p.distance = 999;
            }
        });

        // ================= VARIANT HANDLING START =================
        const allProductIds = allProducts.map(p => p._id);
        if (allProductIds.length > 0) {
            const variants = await VendorProductVariant.find({
                productId: { $in: allProductIds },
                isDeleted: false
            })
                .populate('attributes.variantTypeId', 'name')
                .populate('attributes.valueId', 'name')
                .lean();

            const variantMap = {};
            variants.forEach(v => {
                const pid = v.productId.toString();
                if (!variantMap[pid]) variantMap[pid] = [];
                const mrp = v.pricing?.mrp || 0;
                const sp = v.pricing?.sellingPrice || 0;
                v.discount = mrp > 0 ? Math.round(((mrp - sp) / mrp) * 100) : 0;
                v.label = (v.attributes || []).map(a => a.valueId?.name || a.valueId?.value || '').filter(Boolean).join(' - ') || 'Standard';
                variantMap[pid].push(v);
            });

            // Sort variants for each product
            Object.keys(variantMap).forEach(pid => {
                variantMap[pid].sort(unitAwareSort);
            });

            allProducts.forEach(product => {
                const pid = product._id.toString();
                const productVariants = variantMap[pid] || [];
                if (product.productType?.toLowerCase() === "variant") {
                    product.variants = productVariants;
                    if (productVariants.length > 0) {
                        const cheapestVariant = productVariants.reduce((prev, curr) => {
                            return prev.pricing.sellingPrice < curr.pricing.sellingPrice ? prev : curr;
                        });
                        product.pricing = cheapestVariant.pricing;
                        product.defaultVariantId = cheapestVariant._id;
                    } else {
                        product.variants = [];
                    }
                } else {
                    product.variants = [];
                }
            });
        }
        // ================= VARIANT HANDLING END =================

        // Final sorting by distance (Shortest first)
        allProducts.sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999));

        // Final deduplication by name (keep closest one)
        const finalProducts = [];
        const seenNamesFinal = new Set();
        allProducts.forEach(p => {
            const lowerName = p.name?.toLowerCase() || '';
            if (!seenNamesFinal.has(lowerName)) {
                seenNamesFinal.add(lowerName);
                finalProducts.push(p);
            }
        });

        res.json({ success: true, products: finalProducts, debugLog });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

// GET /website/products
exports.getProducts = async (req, res) => {
    try {
        const { vendorId, categoryId, masterCategory, search, page = 1, limit = 24 } = req.query;
        // VendorProduct.status is Boolean (true = active/enabled)
        const filter = { status: true };
        if (vendorId) filter.vendorId = vendorId;
        if (categoryId) filter.categoryId = categoryId;
        if (masterCategory) filter.masterCategory = masterCategory;

        let products = await VendorProduct.find(filter)
            //change vansh=>
            // .populate('vendorId', 'businessName address')
            .populate('vendorId', 'businessName address serviceType')
            //=>
            .populate('categoryId', 'name')
            .populate('brandId', 'name')
            .select('name images pricing masterCategory vendorId categoryId brandId productType status slug')
            .skip((parseInt(page) - 1) * parseInt(limit))
            .limit(parseInt(limit))
            .sort({ createdAt: -1 })
            .lean();

        if (search) {
            const s = search.toLowerCase();
            products = products.filter(p => p.name?.toLowerCase().includes(s));
        }

        const uniqueProducts = [];
        const seenNames = new Set();
        for (const p of products) {
            const lowerName = p.name?.toLowerCase() || '';
            if (!seenNames.has(lowerName)) {
                seenNames.add(lowerName);
                uniqueProducts.push(p);
            }
        }
        products = uniqueProducts;

        const total = await VendorProduct.countDocuments(filter);
        res.json({ success: true, products, total, page: parseInt(page), totalPages: Math.ceil(total / parseInt(limit)) });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// GET /website/product/:id
exports.getProductById = async (req, res) => {
    try {
        const product = await VendorProduct.findById(req.params.id)
            .populate('vendorId', 'businessName address phone storeSettings profileImage')
            .populate('categoryId', 'name')
            .populate('brandId', 'name')
            .populate('unitId', 'name shortName')
            .lean();
        if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
        res.json({ success: true, product });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// GET /website/product/:id/vendors — all vendors selling same-named product with variant details
exports.getProductVendors = async (req, res) => {
    try {
        const baseProduct = await VendorProduct.findById(req.params.id).lean();
        if (!baseProduct) return res.status(404).json({ success: false, message: 'Product not found' });

        // Escape special regex chars safely (no template literal issues)
        const escapedName = baseProduct.name.replace(/[.*+?^${}()|[\]\\]/g, function (match) { return '\\' + match; });
        const nameRegex = new RegExp('^' + escapedName + '$', 'i');

        //change vansh=>
        // .populate('vendorId', 'businessName address phone storeSettings profileImage status vendorCode')
        const allProducts = await VendorProduct.find({ name: nameRegex, status: true })
            .populate('vendorId', 'businessName address phone storeSettings profileImage status vendorCode serviceType')
            .lean();
        //=>

        // Filter out products where vendor couldn't be populated
        const validProducts = allProducts.filter(p => p.vendorId);

        // Fetch variants for all these products in one query
        const productIds = validProducts.map(p => p._id);
        const variants = await VendorProductVariant.find({ productId: { $in: productIds }, status: true })
            .populate('attributes.variantTypeId', 'name')
            .populate('attributes.valueId', 'name')
            .lean();

        // Group variants by productId
        const variantMap = {};
        variants.forEach(v => {
            const pid = v.productId.toString();
            if (!variantMap[pid]) variantMap[pid] = [];
            const mrp = v.pricing?.mrp || 0;
            const sp = v.pricing?.sellingPrice || 0;
            const discount = mrp > 0 ? Math.round(((mrp - sp) / mrp) * 100) : 0;
            const label = (v.attributes || []).map(a => a.valueId?.name || a.valueId?.value || '').filter(Boolean).join(' - ');
            variantMap[pid].push({ ...v, discount, label: label || 'Standard' });
        });

        // Sort variants for each product
        Object.keys(variantMap).forEach(pid => {
            variantMap[pid].sort(unitAwareSort);
        });

        // Build vendor list
        const vendorList = validProducts.map(p => {
            const pVariants = variantMap[p._id.toString()] || [];
            return {
                vendorProductId: p._id,
                vendor: p.vendorId,
                pricing: p.pricing,
                productType: p.productType,
                variants: pVariants,
            };
        });

        res.json({ success: true, product: baseProduct, vendors: vendorList, total: vendorList.length });
    } catch (err) {
        console.error('getProductVendors error:', err);
        res.status(500).json({ success: false, message: err.message });
    }
};

// GET /website/vendor/:id — single vendor detail with products
exports.getVendorById = async (req, res) => {
    try {
        //change vansh=>
        // .select('businessName ownerName address phone profileImage storeSettings businessDetails status')
        const vendor = await Vendor.findById(req.params.id)
            .select('businessName ownerName address phone profileImage storeSettings businessDetails status serviceType')
            .lean();
        //=>
        if (!vendor) return res.status(404).json({ success: false, message: 'Vendor not found' });

        const products = await VendorProduct.find({ vendorId: req.params.id, status: true })
            .select('name images pricing masterCategory productType slug')
            .lean();

        // -------------------------
        // Fetch Variants for those products
        // -------------------------
        const productIds = products.map(p => p._id);
        const variants = await VendorProductVariant.find({ productId: { $in: productIds }, status: true })
            .populate('attributes.variantTypeId', 'name')
            .populate('attributes.valueId', 'name')
            .lean();

        // Group variants by productId
        const variantMap = {};
        variants.forEach(v => {
            const pid = v.productId.toString();
            if (!variantMap[pid]) variantMap[pid] = [];
            const mrp = v.pricing?.mrp || 0;
            const sp = v.pricing?.sellingPrice || 0;
            const discount = mrp > 0 ? Math.round(((mrp - sp) / mrp) * 100) : 0;
            const label = (v.attributes || []).map(a => a.valueId?.name || a.valueId?.value || '').filter(Boolean).join(' - ');
            variantMap[pid].push({ ...v, discount, label: label || 'Standard' });
        });

        // Sort variants for each product
        Object.keys(variantMap).forEach(pid => {
            variantMap[pid].sort(unitAwareSort);
        });

        // Attach variants to products
        const productsWithVariants = products.map(p => ({
            ...p,
            variants: variantMap[p._id.toString()] || []
        }));

        res.json({ success: true, vendor, products: productsWithVariants });
    } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};
