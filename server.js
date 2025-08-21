// Load environment variables
require('dotenv').config();

// Import required modules
const express = require('express');
const { MongoClient } = require('mongodb');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017';
const DB_NAME = process.env.DB_NAME || 'recipes_db';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('.'));

// Global database connection
let db;

// MongoDB Connection Function
async function connectToMongoDB() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    db = client.db(DB_NAME);
    console.log('✅ Connected to MongoDB successfully');
    
    // Load data if collection is empty
    const count = await db.collection('recipes').countDocuments();
    if (count === 0) {
      console.log('📂 No recipes found, loading data...');
      await loadRecipeData();
    } else {
      console.log(`📊 Found ${count} recipes in database`);
    }
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
}

// Load Recipe Data Function
async function loadRecipeData() {
  try {
    const jsonPath = path.join(__dirname, 'data', 'US_recipes.json');
    
    // Check if data file exists
    if (!fs.existsSync(jsonPath)) {
      console.log('⚠️  US_recipes.json not found in data/ directory');
      console.log('📝 Create data/US_recipes.json with your recipe data');
      return;
    }

    console.log('📖 Reading recipe data...');
    const rawData = fs.readFileSync(jsonPath, 'utf8');
    const data = JSON.parse(rawData);
    
    // Process and clean data
    const recipes = Object.values(data).map(recipe => ({
      cuisine: recipe.cuisine || null,
      title: recipe.title || null,
      rating: isNaN(parseFloat(recipe.rating)) ? null : parseFloat(recipe.rating),
      prep_time: isNaN(parseInt(recipe.prep_time)) ? null : parseInt(recipe.prep_time),
      cook_time: isNaN(parseInt(recipe.cook_time)) ? null : parseInt(recipe.cook_time),
      total_time: isNaN(parseInt(recipe.total_time)) ? null : parseInt(recipe.total_time),
      description: recipe.description || null,
      nutrients: recipe.nutrients || {},
      serves: recipe.serves || null
    }));

    // Insert into database
    await db.collection('recipes').insertMany(recipes);
    console.log(`✅ Inserted ${recipes.length} recipes into database`);
  } catch (error) {
    console.error('❌ Error loading recipe data:', error);
  }
}

// API ENDPOINTS

// Health Check Endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    message: 'Recipe API is running' 
  });
});

// Get All Recipes (Paginated)
app.get('/api/recipes', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    console.log(`📄 Fetching recipes: page ${page}, limit ${limit}`);

    // Get recipes sorted by rating (descending)
    const recipes = await db.collection('recipes')
      .find()
      .sort({ rating: -1 })
      .skip(skip)
      .limit(limit)
      .toArray();

    // Get total count for pagination
    const total = await db.collection('recipes').countDocuments();
    const totalPages = Math.ceil(total / limit);

    res.json({
      page,
      limit,
      total,
      totalPages,
      data: recipes
    });
  } catch (error) {
    console.error('❌ Error fetching recipes:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Search Recipes with Filters
app.get('/api/recipes/search', async (req, res) => {
  try {
    const { calories, title, cuisine, total_time, rating } = req.query;
    const query = {};

    console.log('🔍 Search filters:', req.query);

    // Title filter (case-insensitive partial match)
    if (title) {
      query.title = { $regex: title, $options: 'i' };
    }

    // Cuisine filter (case-insensitive exact match)
    if (cuisine) {
      query.cuisine = { $regex: `^${cuisine}$`, $options: 'i' };
    }

    // Rating filter (>=, <=, =, >, <)
    if (rating) {
      const ratingQuery = parseNumericFilter(rating);
      if (ratingQuery) {
        query.rating = ratingQuery;
      }
    }

    // Total time filter
    if (total_time) {
      const timeQuery = parseNumericFilter(total_time);
      if (timeQuery) {
        query.total_time = timeQuery;
      }
    }

    // Calories filter (nested in nutrients)
    if (calories) {
      const caloriesQuery = parseNumericFilter(calories);
      if (caloriesQuery) {
        query['nutrients.calories'] = caloriesQuery;
      }
    }

    // Execute search
    const recipes = await db.collection('recipes')
      .find(query)
      .sort({ rating: -1 })
      .limit(100) // Limit search results
      .toArray();

    console.log(`✅ Found ${recipes.length} recipes matching search`);

    res.json({ data: recipes });
  } catch (error) {
    console.error('❌ Error searching recipes:', error);
    res.status(500).json({ error: 'Search failed' });
  }
});

// Utility Function: Parse Numeric Filters
function parseNumericFilter(filterString) {
  if (!filterString) return null;

  const trimmed = filterString.trim();
  
  // Handle different operators
  if (trimmed.startsWith('<=')) {
    const value = parseFloat(trimmed.substring(2));
    return isNaN(value) ? null : { $lte: value };
  }
  
  if (trimmed.startsWith('>=')) {
    const value = parseFloat(trimmed.substring(2));
    return isNaN(value) ? null : { $gte: value };
  }
  
  if (trimmed.startsWith('<')) {
    const value = parseFloat(trimmed.substring(1));
    return isNaN(value) ? null : { $lt: value };
  }
  
  if (trimmed.startsWith('>')) {
    const value = parseFloat(trimmed.substring(1));
    return isNaN(value) ? null : { $gt: value };
  }
  
  if (trimmed.startsWith('=')) {
    const value = parseFloat(trimmed.substring(1));
    return isNaN(value) ? null : { $eq: value };
  }

  // Default to exact match
  const value = parseFloat(trimmed);
  return isNaN(value) ? null : { $eq: value };
}

// Start Server
async function startServer() {
  try {
    await connectToMongoDB();
    
    app.listen(PORT, () => {
      console.log(`🚀 Recipe API Server running on http://localhost:${PORT}`);
      console.log(`📖 API Documentation:`);
      console.log(`   - Health: http://localhost:${PORT}/health`);
      console.log(`   - Recipes: http://localhost:${PORT}/api/recipes`);
      console.log(`   - Search: http://localhost:${PORT}/api/recipes/search`);
      console.log(`   - Frontend: http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down server...');
  process.exit(0);
});

// Start the application
startServer();

module.exports = app;
