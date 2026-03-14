const request = require('supertest');
const express = require('express');
const healthRoutes = require('../../src/routes/health');

describe('Health Endpoint', () => {
  let app;

  beforeEach(() => {
    app = express();
    app.use(healthRoutes);
  });

  it('should return 200 with ok status', async () => {
    const response = await request(app).get('/');

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('status', 'ok');
    expect(response.body).toHaveProperty('timestamp');
  });

  it('should return ISO 8601 timestamp', async () => {
    const response = await request(app).get('/');
    const { timestamp } = response.body;

    // Validate ISO 8601 format
    expect(new Date(timestamp).toISOString()).toBe(timestamp);
  });
});
