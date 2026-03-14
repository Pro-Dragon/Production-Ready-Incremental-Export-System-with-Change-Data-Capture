const { createJob, getJob, updateJobStatus, completeJob, failJob, JobStatus } = require('../../src/utils/jobManager');

describe('Job Manager', () => {
  describe('createJob', () => {
    it('should create a new job with correct initial state', () => {
      const job = createJob('consumer-1', 'full', 'full_consumer-1_2025-01-01T00-00-00.csv');

      expect(job).toHaveProperty('jobId');
      expect(job.status).toBe(JobStatus.STARTED);
      expect(job.consumerId).toBe('consumer-1');
      expect(job.exportType).toBe('full');
      expect(job.rowsExported).toBe(0);
      expect(job.error).toBeNull();
    });

    it('should create unique job IDs', () => {
      const job1 = createJob('consumer-1', 'full', 'file1.csv');
      const job2 = createJob('consumer-1', 'full', 'file2.csv');

      expect(job1.jobId).not.toBe(job2.jobId);
    });
  });

  describe('getJob', () => {
    it('should retrieve a created job', () => {
      const created = createJob('consumer-2', 'incremental', 'incremental_consumer-2.csv');
      const retrieved = getJob(created.jobId);

      expect(retrieved).toEqual(created);
    });

    it('should return null for non-existent job', () => {
      const job = getJob('non-existent-id');
      expect(job).toBeNull();
    });
  });

  describe('updateJobStatus', () => {
    it('should update job status', () => {
      const job = createJob('consumer-3', 'delta', 'delta_consumer-3.csv');
      const updated = updateJobStatus(job.jobId, JobStatus.COMPLETED, { rowsExported: 100 });

      expect(updated.status).toBe(JobStatus.COMPLETED);
      expect(updated.rowsExported).toBe(100);
      expect(updated.completedAt).toBeDefined();
      expect(updated.duration).toBeDefined();
    });

    it('should throw error for non-existent job', () => {
      expect(() => {
        updateJobStatus('non-existent-id', JobStatus.COMPLETED);
      }).toThrow();
    });
  });

  describe('completeJob', () => {
    it('should mark job as completed', () => {
      const job = createJob('consumer-4', 'full', 'full_consumer-4.csv');
      const completed = completeJob(job.jobId, 500);

      expect(completed.status).toBe(JobStatus.COMPLETED);
      expect(completed.rowsExported).toBe(500);
      expect(completed.error).toBeNull();
    });
  });

  describe('failJob', () => {
    it('should mark job as failed with error message', () => {
      const job = createJob('consumer-5', 'incremental', 'incremental_consumer-5.csv');
      const error = new Error('Database connection lost');
      const failed = failJob(job.jobId, error);

      expect(failed.status).toBe(JobStatus.FAILED);
      expect(failed.error).toBe('Database connection lost');
    });
  });
});
