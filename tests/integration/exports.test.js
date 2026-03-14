const request = require('supertest');
const express = require('express');
const exportRoutes = require('../../src/routes/exports');

// Mock the database module
jest.mock('../../src/db', () => ({
  getWatermark: jest.fn(),
  upsertWatermark: jest.fn(),
  getUsersForFullExport: jest.fn(),
  getUsersForIncrementalExport: jest.fn(),
  getUsersForDeltaExport: jest.fn(),
  getMaxUpdatedAt: jest.fn(),
}));

const db = require('../../src/db');

describe('Export Endpoints', () => {
  let app;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use(exportRoutes);
    jest.clearAllMocks();
  });

  describe('POST /full', () => {
    it('should return 202 Accepted with job details', async () => {
      const response = await request(app)
        .post('/full')
        .set('X-Consumer-ID', 'consumer-1');

      expect(response.status).toBe(202);
      expect(response.body).toHaveProperty('jobId');
      expect(response.body).toHaveProperty('status', 'started');
      expect(response.body).toHaveProperty('exportType', 'full');
      expect(response.body).toHaveProperty('outputFilename');
      expect(response.body.outputFilename).toMatch(/^full_consumer-1_/);
    });

    it('should return 400 if X-Consumer-ID header is missing', async () => {
      const response = await request(app).post('/full');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    it('should return consistent jobId format', async () => {
      const response = await request(app)
        .post('/full')
        .set('X-Consumer-ID', 'consumer-2');

      const { jobId } = response.body;
      // UUID v4 format check (rough)
      expect(jobId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    });
  });

  describe('POST /incremental', () => {
    it('should return 202 Accepted with correct export type', async () => {
      const response = await request(app)
        .post('/incremental')
        .set('X-Consumer-ID', 'consumer-3');

      expect(response.status).toBe(202);
      expect(response.body.exportType).toBe('incremental');
      expect(response.body.outputFilename).toMatch(/^incremental_consumer-3_/);
    });

    it('should return 400 without consumer ID header', async () => {
      const response = await request(app).post('/incremental');
      expect(response.status).toBe(400);
    });
  });

  describe('POST /delta', () => {
    it('should return 202 Accepted with correct export type', async () => {
      const response = await request(app)
        .post('/delta')
        .set('X-Consumer-ID', 'consumer-4');

      expect(response.status).toBe(202);
      expect(response.body.exportType).toBe('delta');
      expect(response.body.outputFilename).toMatch(/^delta_consumer-4_/);
    });

    it('should return 400 without consumer ID header', async () => {
      const response = await request(app).post('/delta');
      expect(response.status).toBe(400);
    });
  });

  describe('GET /watermark', () => {
    it('should return 404 when watermark does not exist', async () => {
      db.getWatermark.mockResolvedValue(null);

      const response = await request(app)
        .get('/watermark')
        .set('X-Consumer-ID', 'unknown-consumer');

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error');
    });

    it('should return watermark when it exists', async () => {
      const mockWatermark = {
        consumer_id: 'consumer-5',
        last_exported_at: new Date('2025-01-01T00:00:00Z'),
      };
      db.getWatermark.mockResolvedValue(mockWatermark);

      const response = await request(app)
        .get('/watermark')
        .set('X-Consumer-ID', 'consumer-5');

      expect(response.status).toBe(200);
      expect(response.body.consumerId).toBe('consumer-5');
      expect(response.body).toHaveProperty('lastExportedAt');
    });

    it('should return 400 without consumer ID header', async () => {
      const response = await request(app).get('/watermark');
      expect(response.status).toBe(400);
    });
  });

  describe('GET /jobs/:jobId', () => {
    it('should return 404 for non-existent job', async () => {
      const response = await request(app).get('/jobs/non-existent-id');

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error');
    });

    it('should return job details when job exists', async () => {
      // First create a job
      const createResponse = await request(app)
        .post('/full')
        .set('X-Consumer-ID', 'consumer-6');

      const { jobId } = createResponse.body;

      // Then retrieve it
      const getResponse = await request(app).get(`/jobs/${jobId}`);

      expect(getResponse.status).toBe(200);
      expect(getResponse.body.jobId).toBe(jobId);
      expect(getResponse.body).toHaveProperty('status');
      expect(getResponse.body).toHaveProperty('exportType');
      expect(getResponse.body).toHaveProperty('outputFilename');
      expect(getResponse.body).toHaveProperty('rowsExported');
      expect(getResponse.body).toHaveProperty('createdAt');
    });
  });

  describe('Consumer ID extraction', () => {
    it('should handle special characters in consumer ID', async () => {
      const response = await request(app)
        .post('/full')
        .set('X-Consumer-ID', 'consumer-abc_123');

      expect(response.status).toBe(202);
      expect(response.body.outputFilename).toContain('consumer-abc_123');
    });

    it('should distinguish between different consumer IDs', async () => {
      const response1 = await request(app)
        .post('/full')
        .set('X-Consumer-ID', 'consumer-a');

      const response2 = await request(app)
        .post('/full')
        .set('X-Consumer-ID', 'consumer-b');

      expect(response1.body.outputFilename).toContain('consumer-a');
      expect(response2.body.outputFilename).toContain('consumer-b');
    });
  });
});
