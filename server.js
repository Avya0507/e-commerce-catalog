const express = require("express");
const mongoose = require("mongoose");

const app = express();
app.use(express.json());

// Connect MongoDB
mongoose.connect("mongodb://127.0.0.1:27017/ecommerceDB")
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.log(err));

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

// CREATE PRODUCT
app.post("/api/products", async (req, res) => {
  const product = new Product(req.body);
  await product.save();
  res.status(201).json(product);
});

// ADD REVIEW
app.post("/api/products/:id/review", async (req, res) => {
  const product = await Product.findById(req.params.id);
  product.reviews.push(req.body);
  product.calculateAvgRating();
  await product.save();
  res.json(product);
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

app.listen(3000, () => {
  console.log("Server running on port 3000");
});