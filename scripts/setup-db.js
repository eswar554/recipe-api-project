const { MongoClient } = require('mongodb');
require('dotenv').config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017';
const DB_NAME = process.env.DB_NAME || 'recipes_db';

async function setupDatabase() {
  const client = new MongoClient(MONGODB_URI);
  
  try {
    console.log('🔄 Connecting to MongoDB...');
    await client.connect();
    console.log('✅ Connected to MongoDB');
    
    const db = client.db(DB_NAME);
    const collection = db.collection('recipes');
    
    console.log('📊 Creating database indexes for better performance...');
    
    // Create indexes for better query performance
    await collection.createIndex({ rating: -1 });
    await collection.createIndex({ title: 'text' });
    await collection.createIndex({ cuisine: 1 });
    await collection.createIndex({ total_time: 1 });
    await collection.createIndex({ 'nutrients.calories': 1 });
    
    // Compound index for common filter combinations
    await collection.createIndex({ 
      rating: -1, 
      total_time: 1, 
      cuisine: 1 
    });
    
    console.log('✅ Database indexes created successfully');
    
    // Get collection stats
    const stats = await collection.stats();
    console.log(`📈 Collection Statistics:
      - Total documents: ${stats.count || 0}
      - Storage size: ${Math.round((stats.storageSize || 0) / 1024)} KB
      - Number of indexes: ${stats.nindexes || 0}`);
    
  } catch (error) {
    console.error('❌ Database setup error:', error);
  } finally {
    await client.close();
    console.log('🔌 Database connection closed');
  }
}

// Data validation
async function validateData() {
  const client = new MongoClient(MONGODB_URI);
  
  try {
    await client.connect();
    const db = client.db(DB_NAME);
    const collection = db.collection('recipes');
    
    console.log('🔍 Validating data quality...');
    
    const totalDocs = await collection.countDocuments();
    const withRating = await collection.countDocuments({ rating: { $ne: null } });
    const withTotalTime = await collection.countDocuments({ total_time: { $ne: null } });
    const withCalories = await collection.countDocuments({ 'nutrients.calories': { $exists: true } });
    
    console.log(`📊 Data Quality Report:
      - Total recipes: ${totalDocs}
      - With ratings: ${withRating} (${Math.round(withRating/totalDocs*100)}%)
      - With total time: ${withTotalTime} (${Math.round(withTotalTime/totalDocs*100)}%)
      - With calories: ${withCalories} (${Math.round(withCalories/totalDocs*100)}%)`);
    
    // Sample top-rated recipes
    const topRated = await collection
      .find({ rating: { $gte: 4.8 } })
      .limit(5)
      .project({ title: 1, rating: 1, cuisine: 1 })
      .toArray();
    
    console.log('\n⭐ Top Rated Recipes:');
    topRated.forEach(recipe => {
      console.log(`  - ${recipe.title} (${recipe.rating}★) - ${recipe.cuisine}`);
    });
    
  } catch (error) {
    console.error('❌ Data validation error:', error);
  } finally {
    await client.close();
  }
}

// Command line interface
const command = process.argv[2];

switch (command) {
  case 'setup':
    setupDatabase();
    break;
  case 'validate':
    validateData();
    break;
  case 'all':
    setupDatabase().then(() => validateData());
    break;
  default:
    console.log(`
Database Setup Script

Usage: node scripts/setup-db.js [command]

Commands:
  setup     - Create database indexes
  validate  - Check data quality
  all       - Run setup and validation

Example: node scripts/setup-db.js setup
    `);
}
