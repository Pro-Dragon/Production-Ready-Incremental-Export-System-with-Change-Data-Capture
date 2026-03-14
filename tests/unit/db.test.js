const db = require('../../src/db');

// Mock the pg module
jest.mock('pg', () => ({
  Pool: jest.fn().mockImplementation(() => ({
    query: jest.fn(),
    connect: jest.fn(),
    on: jest.fn(),
    end: jest.fn(),
  })),
}));

describe('Database Module', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getWatermark', () => {
    it('should call query with correct SQL', async () => {
      const mockPool = db.pool;
      mockPool.query = jest.fn().mockResolvedValue({
        rows: [
          {
            consumer_id: 'consumer-1',
            last_exported_at: new Date('2025-01-01T00:00:00Z'),
          },
        ],
      });

      const result = await db.getWatermark('consumer-1');

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('watermarks'),
        expect.arrayContaining(['consumer-1'])
      );
      expect(result.consumer_id).toBe('consumer-1');
    });

    it('should return null for non-existent consumer', async () => {
      const mockPool = db.pool;
      mockPool.query = jest.fn().mockResolvedValue({ rows: [] });

      const result = await db.getWatermark('unknown-consumer');

      expect(result).toBeNull();
    });
  });

  describe('upsertWatermark', () => {
    it('should insert new watermark for new consumer', async () => {
      const mockPool = db.pool;
      mockPool.query = jest.fn().mockResolvedValue({
        rows: [
          {
            consumer_id: 'new-consumer',
            last_exported_at: new Date('2025-01-01T10:00:00Z'),
          },
        ],
      });

      const result = await db.upsertWatermark('new-consumer', new Date('2025-01-01T10:00:00Z'));

      expect(result.consumer_id).toBe('new-consumer');
      expect(mockPool.query).toHaveBeenCalled();
    });

    it('should update existing watermark', async () => {
      const mockPool = db.pool;
      mockPool.query = jest.fn().mockResolvedValue({
        rows: [
          {
            consumer_id: 'existing-consumer',
            last_exported_at: new Date('2025-01-02T10:00:00Z'),
          },
        ],
      });

      const result = await db.upsertWatermark('existing-consumer', new Date('2025-01-02T10:00:00Z'));

      expect(result.consumer_id).toBe('existing-consumer');
    });
  });

  describe('getUsersForFullExport', () => {
    it('should fetch non-deleted users', async () => {
      const mockPool = db.pool;
      const mockUsers = [
        {
          id: 1,
          name: 'User 1',
          email: 'user1@example.com',
          created_at: new Date('2025-01-01T00:00:00Z'),
          updated_at: new Date('2025-01-01T00:00:00Z'),
          is_deleted: false,
        },
      ];
      mockPool.query = jest.fn().mockResolvedValue({ rows: mockUsers });

      const result = await db.getUsersForFullExport();

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('is_deleted = FALSE')
      );
      expect(result).toEqual(mockUsers);
    });

    it('should exclude deleted users', async () => {
      const mockPool = db.pool;
      mockPool.query = jest.fn().mockResolvedValue({ rows: [] });

      await db.getUsersForFullExport();

      const sql = mockPool.query.mock.calls[0][0];
      expect(sql).toContain('is_deleted = FALSE');
    });
  });

  describe('getUsersForIncrementalExport', () => {
    it('should query users updated after watermark', async () => {
      const mockPool = db.pool;
      const sinceDate = new Date('2025-01-01T00:00:00Z');
      mockPool.query = jest.fn().mockResolvedValue({ rows: [] });

      await db.getUsersForIncrementalExport(sinceDate);

      expect(mockPool.query).toHaveBeenCalledWith(
        expect.stringContaining('updated_at >'),
        expect.arrayContaining([sinceDate])
      );
    });

    it('should exclude deleted users in incremental export', async () => {
      const mockPool = db.pool;
      mockPool.query = jest.fn().mockResolvedValue({ rows: [] });

      await db.getUsersForIncrementalExport(new Date());

      const sql = mockPool.query.mock.calls[0][0];
      expect(sql).toContain('is_deleted = FALSE');
    });
  });

  describe('getUsersForDeltaExport', () => {
    it('should query users including deleted records', async () => {
      const mockPool = db.pool;
      mockPool.query = jest.fn().mockResolvedValue({ rows: [] });

      await db.getUsersForDeltaExport(new Date('2025-01-01T00:00:00Z'));

      const sql = mockPool.query.mock.calls[0][0];
      expect(sql).toContain('updated_at >');
      expect(sql).not.toContain('is_deleted = FALSE');
    });
  });

  describe('getMaxUpdatedAt', () => {
    it('should return max updated_at for users', async () => {
      const mockPool = db.pool;
      const maxDate = new Date('2025-01-10T00:00:00Z');
      mockPool.query = jest.fn().mockResolvedValue({
        rows: [{ max_updated_at: maxDate }],
      });

      const result = await db.getMaxUpdatedAt([1, 2, 3]);

      expect(result).toEqual(maxDate);
    });

    it('should handle empty user list', async () => {
      const result = await db.getMaxUpdatedAt([]);
      expect(result).toBeNull();
    });
  });
});
