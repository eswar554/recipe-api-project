const axios = require('axios');

const API_BASE = 'http://localhost:5000/api';

let testResults = {
  passed: 0,
  failed: 0,
  tests: []
};

async function runTest(name, testFunction) {
  console.log(`\n🧪 Testing: ${name}`);
  try {
    await testFunction();
    console.log(`✅ PASSED: ${name}`);
    testResults.passed++;
    testResults.tests.push({ name, status: 'PASSED' });
  } catch (error) {
    console.log(`❌ FAILED: ${name}`);
    console.log(`   Error: ${error.message}`);
    testResults.failed++;
    testResults.tests.push({ name, status: 'FAILED', error: error.message });
  }
}

// Test 1: Health Check
async function testHealthCheck() {
  const response = await axios.get('http://localhost:5000/health');
  
  if (response.status !== 200) {
    throw new Error(`Expected status 200, got ${response.status}`);
  }
  
  if (!response.data.status || response.data.status !== 'OK') {
    throw new Error('Health check failed');
  }
}

// Test 2: Get Recipes
async function testGetRecipes() {
  const response = await axios.get(`${API_BASE}/recipes?page=1&limit=10`);
  
  if (response.status !== 200) {
    throw new Error(`Expected status 200, got ${response.status}`);
  }
  
  const requiredFields = ['page', 'limit', 'total', 'data'];
  requiredFields.forEach(field => {
    if (!(field in response.data)) {
      throw new Error(`Response missing field: ${field}`);
    }
  });
  
  if (!Array.isArray(response.data.data)) {
    throw new Error('Data field is not an array');
  }
}

// Test 3: Search by Title
async function testSearchByTitle() {
  const response = await axios.get(`${API_BASE}/recipes/search?title=chicken`);
  
  if (!Array.isArray(response.data.data)) {
    throw new Error('Search data is not an array');
  }
  
  // Check if results contain the search term
  if (response.data.data.length > 0) {
    const hasMatchingTitle = response.data.data.some(recipe => 
      recipe.title && recipe.title.toLowerCase().includes('chicken')
    );
    
    if (!hasMatchingTitle) {
      console.log('⚠️  Warning: Some search results may not contain the search term');
    }
  }
}

// Test 4: Search by Rating
async function testSearchByRating() {
  const response = await axios.get(`${API_BASE}/recipes/search?rating=>=4.5`);
  
  if (!Array.isArray(response.data.data)) {
    throw new Error('Search data is not an array');
  }
  
  // Check if all results meet the rating criteria
  const allMeetCriteria = response.data.data.every(recipe => 
    recipe.rating === null || recipe.rating >= 4.5
  );
  
  if (response.data.data.length > 0 && !allMeetCriteria) {
    throw new Error('Some search results do not meet rating criteria');
  }
}

// Test 5: Multiple Filters
async function testMultipleFilters() {
  const response = await axios.get(
    `${API_BASE}/recipes/search?title=cake&rating=>=4.0&total_time=<=60`
  );
  
  if (!Array.isArray(response.data.data)) {
    throw new Error('Search data is not an array');
  }
  
  console.log(`   Found ${response.data.data.length} recipes matching multiple filters`);
}

// Test 6: Performance Test
async function testPerformance() {
  const startTime = Date.now();
  
  const promises = [
    axios.get(`${API_BASE}/recipes?limit=10`),
    axios.get(`${API_BASE}/recipes/search?title=pasta`),
    axios.get(`${API_BASE}/recipes/search?rating=>=4.0`),
  ];
  
  await Promise.all(promises);
  
  const endTime = Date.now();
  const duration = endTime - startTime;
  
  if (duration > 5000) {
    throw new Error(`Performance test failed: ${duration}ms (expected < 5000ms)`);
  }
  
  console.log(`   Performance: ${duration}ms for 3 concurrent requests`);
}

// Main test runner
async function runAllTests() {
  console.log('🚀 Starting Recipe API Tests...\n');
  
  // Check if server is accessible
  try {
    await axios.get('http://localhost:5000/health');
    console.log('✅ Server is accessible\n');
  } catch (error) {
    console.log('❌ Server is not accessible. Please start the server first.');
    console.log('   Run: npm start or npm run dev\n');
    process.exit(1);
  }
  
  // Run all tests
  await runTest('Health Check', testHealthCheck);
  await runTest('Get Recipes', testGetRecipes);
  await runTest('Search by Title', testSearchByTitle);
  await runTest('Search by Rating', testSearchByRating);
  await runTest('Multiple Filters', testMultipleFilters);
  await runTest('Performance Test', testPerformance);
  
  // Print summary
  console.log('\n' + '='.repeat(50));
  console.log('🎯 TEST SUMMARY');
  console.log('='.repeat(50));
  console.log(`✅ Passed: ${testResults.passed}`);
  console.log(`❌ Failed: ${testResults.failed}`);
  console.log(`📊 Total: ${testResults.passed + testResults.failed}`);
  console.log(`🎉 Success Rate: ${Math.round((testResults.passed / (testResults.passed + testResults.failed)) * 100)}%`);
  
  if (testResults.failed > 0) {
    console.log('\n❌ Failed Tests:');
    testResults.tests
      .filter(test => test.status === 'FAILED')
      .forEach(test => {
        console.log(`   - ${test.name}: ${test.error}`);
      });
  }
  
  console.log('\n' + '='.repeat(50));
  
  process.exit(testResults.failed > 0 ? 1 : 0);
}

// Command line interface
if (require.main === module) {
  runAllTests();
}

module.exports = { runAllTests };
