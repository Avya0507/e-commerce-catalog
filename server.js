const express = require("express");
const mongoose = require("mongoose");

const app = express();
app.use(express.json());

// 1. DYNAMIC PORT: Render provides a port, or we use 3000 locally
const PORT = process.env.PORT || 3000;

// 2. DYNAMIC MONGODB: Uses your Render Environment Variable or local DB
const dbURI = "mongodb+srv://junejav12_db_user:05JUL2006@cluster0.xxxx.mongodb.net/ecommerceDB?retryWrites=true&w=majority";

// Connect MongoDB
mongoose.connect(dbURI)
  .then(() => console.log("✅ MongoDB Connected Successfully"))
  .catch(err => console.log("❌ MongoDB Connection Error: ", err));

/* =========================
   SUB-SCHEMAS
=========================*/

// Variant Schema
const variantSchema = new mongoose.Schema({
  sku: { type: String, required: true },
  color: String,
  price: Number,
  stock: { type: Number, default: 0 }
});

// Review Schema
const reviewSchema = new mongoose.Schema({
  userId: mongoose.Schema.Types.ObjectId,
  rating: { type: Number, min: 1, max: 5 },
  comment: String
}, { timestamps: true });

/* =========================
   MAIN PRODUCT SCHEMA
=========================*/

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, index: true },
  category: { type: String, required: true, index: true },
  variants: [variantSchema],
  reviews: [reviewSchema],
  avgRating: { type: Number, default: 0 }
}, { timestamps: true });

/* =========================
   INDEXING
=========================*/

productSchema.index({ category: 1 });
productSchema.index({ "variants.sku": 1 });

/* =========================
   STOCK UPDATE METHOD
=========================*/

productSchema.methods.updateStock = function(sku, quantity) {
  const variant = this.variants.find(v => v.sku === sku);
  if (!variant) throw new Error("Variant not found");
  variant.stock += quantity;
  return this.save();
};

/* =========================
   AUTO CALCULATE AVG RATING
=========================*/

productSchema.methods.calculateAvgRating = function() {
  if (this.reviews.length === 0) {
    this.avgRating = 0;
  } else {
    const total = this.reviews.reduce((sum, r) => sum + r.rating, 0);
    this.avgRating = total / this.reviews.length;
  }
};

const Product = mongoose.model("Product", productSchema);

/* =========================
   ROUTES
=========================*/

// HOME ROUTE (Fixes "Cannot GET /")
app.get("/", (req, res) => {
  res.send("<h1>E-commerce API is Live!</h1><p>Use /api/products to view the catalog.</p>");
});

// CREATE PRODUCT
app.post("/api/products", async (req, res) => {
  try {
    const product = new Product(req.body);
    await product.save();
    res.status(201).json(product);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET ALL PRODUCTS (To see your data)
app.get("/api/products", async (req, res) => {
  try {
    const products = await Product.find();
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ADD REVIEW
app.post("/api/products/:id/review", async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    product.reviews.push(req.body);
    product.calculateAvgRating();
    await product.save();
    res.json(product);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// AGGREGATION – CATEGORY RATINGS
app.get("/api/category-ratings", async (req, res) => {
  const result = await Product.aggregate([
    {
      $group: {
        _id: "$category",
        avgCategoryRating: { $avg: "$avgRating" }
      }
    }
  ]);
  res.json(result);
});

// LOW STOCK PRODUCTS
app.get("/api/low-stock", async (req, res) => {
  const result = await Product.aggregate([
    { $unwind: "$variants" },
    { $match: { "variants.stock": { $lt: 5 } } },
    {
      $project: {
        name: 1,
        "variants.sku": 1,
        "variants.stock": 1
      }
    }
  ]);
  res.json(result);
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
