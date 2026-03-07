const express = require("express");
const mongoose = require("mongoose");

const app = express();
app.use(express.json());

// =========================
// 1. PORT CONFIGURATION
// =========================
const PORT = process.env.PORT || 3000;

// =========================
// 2. MONGODB CONNECTION
// =========================
// Uses Render environment variable MONGO_URI, or local MongoDB for testing
const dbURI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/ecommerceDB";

mongoose.connect(dbURI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => console.log("✅ MongoDB Connected Successfully"))
.catch(err => console.log("❌ MongoDB Connection Error: ", err));

// =========================
// 3. SCHEMAS
// =========================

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

// Main Product Schema
const productSchema = new mongoose.Schema({
  name: { type: String, required: true, index: true },
  category: { type: String, required: true, index: true },
  variants: [variantSchema],
  reviews: [reviewSchema],
  avgRating: { type: Number, default: 0 }
}, { timestamps: true });

// Indexing for performance
productSchema.index({ category: 1 });
productSchema.index({ "variants.sku": 1 });

// =========================
// 4. METHODS
// =========================

// Update stock for a variant
productSchema.methods.updateStock = function(sku, quantity) {
  const variant = this.variants.find(v => v.sku === sku);
  if (!variant) throw new Error("Variant not found");
  variant.stock += quantity;
  return this.save();
};

// Calculate average rating
productSchema.methods.calculateAvgRating = function() {
  if (this.reviews.length === 0) {
    this.avgRating = 0;
  } else {
    const total = this.reviews.reduce((sum, r) => sum + r.rating, 0);
    this.avgRating = total / this.reviews.length;
  }
};

const Product = mongoose.model("Product", productSchema);

// =========================
// 5. ROUTES
// =========================

// Home route
app.get("/", (req, res) => {
  res.send("<h1>E-commerce API is Live!</h1><p>Use /api/products to view the catalog.</p>");
});

// Create product
app.post("/api/products", async (req, res) => {
  try {
    const product = new Product(req.body);
    await product.save();
    res.status(201).json(product);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Get all products
app.get("/api/products", async (req, res) => {
  try {
    const products = await Product.find();
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add review to a product
app.post("/api/products/:id/review", async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });
    product.reviews.push(req.body);
    product.calculateAvgRating();
    await product.save();
    res.json(product);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Aggregation – average rating per category
app.get("/api/category-ratings", async (req, res) => {
  try {
    const result = await Product.aggregate([
      { $group: { _id: "$category", avgCategoryRating: { $avg: "$avgRating" } } }
    ]);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Low stock products (<5 units)
app.get("/api/low-stock", async (req, res) => {
  try {
    const result = await Product.aggregate([
      { $unwind: "$variants" },
      { $match: { "variants.stock": { $lt: 5 } } },
      { $project: { name: 1, "variants.sku": 1, "variants.stock": 1 } }
    ]);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =========================
// 6. START SERVER
// =========================
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
