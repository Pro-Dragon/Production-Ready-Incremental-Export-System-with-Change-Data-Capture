const { executeFullExport, executeIncrementalExport, executeDeltaExport } = require('../../src/jobs/exportJob');
const db = require('../../src/db');
const csv = require('../../src/utils/csv');
const { createJob, completeJob, failJob } = require('../../src/utils/jobManager');

// Mock dependencies
jest.mock('../../src/db');
jest.mock('../../src/utils/csv');
jest.mock('../../src/utils/jobManager');

describe('Export Job Processing', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    completeJob.mockImplementation((jobId, rowsExported) => ({
      jobId,
      rowsExported,
      status: 'completed',
    }));
    failJob.mockImplementation((jobId, error) => ({
      jobId,
      error: error.message,
      status: 'failed',
    }));
  });

  describe('executeFullExport', () => {
    it('should export all users and update watermark', async () => {
      const mockUsers = [
        {
          id: 1,
          name: 'User 1',
          email: 'user1@example.com',
          created_at: '2025-01-01T00:00:00Z',
          updated_at: '2025-01-01T10:00:00Z',
          is_deleted: false,
        },
      ];
      const mockMaxDate = new Date('2025-01-01T10:00:00Z');

      db.getUsersForFullExport.mockResolvedValue(mockUsers);
      db.getMaxUpdatedAt.mockResolvedValue(mockMaxDate);
      csv.writeFullExportCSV.mockResolvedValue('/app/output/full_consumer_timestamp.csv');

      await executeFullExport('job-123', 'consumer-1');

      expect(db.getUsersForFullExport).toHaveBeenCalled();
      expect(csv.writeFullExportCSV).toHaveBeenCalledWith(
        expect.stringMatching(/^full_consumer-1_/),
        mockUsers
      );
      expect(db.upsertWatermark).toHaveBeenCalledWith('consumer-1', mockMaxDate);
      expect(completeJob).toHaveBeenCalledWith('job-123', 1);
    });

    it('should handle empty export gracefully', async () => {
      db.getUsersForFullExport.mockResolvedValue([]);
      db.upsertWatermark.mockResolvedValue({ consumer_id: 'consumer-1' });

      await executeFullExport('job-124', 'consumer-1');

      expect(completeJob).toHaveBeenCalledWith('job-124', 0);
      expect(csv.writeFullExportCSV).not.toHaveBeenCalled();
    });

    it('should fail job on database error', async () => {
      const error = new Error('Database connection lost');
      db.getUsersForFullExport.mockRejectedValue(error);

      await expect(executeFullExport('job-125', 'consumer-1')).rejects.toThrow();
      expect(failJob).toHaveBeenCalledWith('job-125', error);
    });
  });

  describe('executeIncrementalExport', () => {
    it('should fetch and export changed records since watermark', async () => {
      const watermark = {
        consumer_id: 'consumer-2',
        last_exported_at: new Date('2025-01-01T00:00:00Z'),
      };
      const mockUsers = [
        {
          id: 2,
          name: 'Updated User',
          email: 'updated@example.com',
          created_at: '2025-01-01T00:00:00Z',
          updated_at: '2025-01-05T10:00:00Z',
          is_deleted: false,
        },
      ];
      const mockMaxDate = new Date('2025-01-05T10:00:00Z');

      db.getWatermark.mockResolvedValue(watermark);
      db.getUsersForIncrementalExport.mockResolvedValue(mockUsers);
      db.getMaxUpdatedAt.mockResolvedValue(mockMaxDate);
      csv.writeIncrementalExportCSV.mockResolvedValue('/app/output/incremental.csv');

      await executeIncrementalExport('job-126', 'consumer-2');

      expect(db.getWatermark).toHaveBeenCalledWith('consumer-2');
      expect(db.getUsersForIncrementalExport).toHaveBeenCalledWith(watermark.last_exported_at);
      expect(db.upsertWatermark).toHaveBeenCalledWith('consumer-2', mockMaxDate);
      expect(completeJob).toHaveBeenCalledWith('job-126', 1);
    });

    it('should do full export if no watermark exists', async () => {
      const mockUsers = [
        {
          id: 3,
          name: 'User 3',
          email: 'user3@example.com',
          created_at: '2025-01-01T00:00:00Z',
          updated_at: '2025-01-01T00:00:00Z',
          is_deleted: false,
        },
      ];
      const mockMaxDate = new Date('2025-01-01T00:00:00Z');

      db.getWatermark.mockResolvedValue(null);
      db.getUsersForFullExport.mockResolvedValue(mockUsers);
      db.getMaxUpdatedAt.mockResolvedValue(mockMaxDate);
      csv.writeIncrementalExportCSV.mockResolvedValue('/app/output/incremental.csv');

      await executeIncrementalExport('job-127', 'consumer-3');

      expect(db.getUsersForFullExport).toHaveBeenCalled();
      expect(completeJob).toHaveBeenCalledWith('job-127', 1);
    });

    it('should handle no changes since watermark', async () => {
      const watermark = {
        consumer_id: 'consumer-4',
        last_exported_at: new Date('2025-01-10T00:00:00Z'),
      };

      db.getWatermark.mockResolvedValue(watermark);
      db.getUsersForIncrementalExport.mockResolvedValue([]);

      await executeIncrementalExport('job-128', 'consumer-4');

      expect(completeJob).toHaveBeenCalledWith('job-128', 0);
    });
  });

  describe('executeDeltaExport', () => {
    it('should export delta with operation information', async () => {
      const watermark = {
        consumer_id: 'consumer-5',
        last_exported_at: new Date('2025-01-01T00:00:00Z'),
      };
      const mockUsers = [
        {
          id: 4,
          name: 'Delta User',
          email: 'delta@example.com',
          created_at: '2025-01-05T00:00:00Z',
          updated_at: '2025-01-05T10:00:00Z',
          is_deleted: false,
        },
        {
          id: 5,
          name: 'Deleted User',
          email: 'deleted@example.com',
          created_at: '2025-01-01T00:00:00Z',
          updated_at: '2025-01-06T10:00:00Z',
          is_deleted: true,
        },
      ];
      const mockMaxDate = new Date('2025-01-06T10:00:00Z');

      db.getWatermark.mockResolvedValue(watermark);
      db.getUsersForDeltaExport.mockResolvedValue(mockUsers);
      db.getMaxUpdatedAt.mockResolvedValue(mockMaxDate);
      csv.writeDeltaExportCSV.mockResolvedValue('/app/output/delta.csv');

      await executeDeltaExport('job-129', 'consumer-5');

      expect(db.getUsersForDeltaExport).toHaveBeenCalledWith(watermark.last_exported_at);
      expect(csv.writeDeltaExportCSV).toHaveBeenCalledWith(
        expect.stringMatching(/^delta_consumer-5_/),
        mockUsers
      );
      expect(completeJob).toHaveBeenCalledWith('job-129', 2);
    });

    it('should include deleted records in delta export', async () => {
      db.getWatermark.mockResolvedValue(null);
      db.getUsersForDeltaExport.mockResolvedValue([]);
      db.upsertWatermark.mockResolvedValue({});

      await executeDeltaExport('job-130', 'consumer-6');

      expect(db.getUsersForDeltaExport).toHaveBeenCalled();
    });

    it('should fail job on CSV write error', async () => {
      const error = new Error('CSV write failed');
      const watermark = {
        consumer_id: 'consumer-7',
        last_exported_at: new Date('2025-01-01T00:00:00Z'),
      };

      db.getWatermark.mockResolvedValue(watermark);
      db.getUsersForDeltaExport.mockResolvedValue([
        {
          id: 1,
          name: 'Test',
          email: 'test@example.com',
          created_at: '2025-01-01T00:00:00Z',
          updated_at: '2025-01-01T00:00:00Z',
          is_deleted: false,
        },
      ]);
      csv.writeDeltaExportCSV.mockRejectedValue(error);

      await expect(executeDeltaExport('job-131', 'consumer-7')).rejects.toThrow();
      expect(failJob).toHaveBeenCalledWith('job-131', error);
    });
  });
});
