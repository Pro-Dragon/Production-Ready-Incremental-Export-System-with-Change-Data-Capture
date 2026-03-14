// Setup file for Jest tests
// This runs before each test suite

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://user:password@localhost:5432/test_db';
process.env.PORT = 8081;
process.env.LOG_LEVEL = 'error'; // Quiet logs during tests
