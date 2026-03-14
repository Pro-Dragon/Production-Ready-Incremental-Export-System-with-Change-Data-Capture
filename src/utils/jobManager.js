const { v4: uuidv4 } = require('uuid');
const logger = require('../logger');

// In-memory job store
const jobs = new Map();

const JobStatus = {
  STARTED: 'started',
  COMPLETED: 'completed',
  FAILED: 'failed',
};

function createJob(consumerId, exportType, outputFilename) {
  const jobId = uuidv4();
  const job = {
    jobId,
    status: JobStatus.STARTED,
    consumerId,
    exportType,
    outputFilename,
    createdAt: new Date(),
    startedAt: new Date(),
    completedAt: null,
    rowsExported: 0,
    error: null,
  };
  jobs.set(jobId, job);
  return job;
}

function getJob(jobId) {
  return jobs.get(jobId) || null;
}

function updateJobStatus(jobId, status, data = {}) {
  const job = jobs.get(jobId);
  if (!job) {
    throw new Error(`Job ${jobId} not found`);
  }

  job.status = status;
  if (status === JobStatus.COMPLETED) {
    job.completedAt = new Date();
    job.duration = job.completedAt - job.startedAt;
  }
  if (status === JobStatus.FAILED) {
    job.completedAt = new Date();
    job.duration = job.completedAt - job.startedAt;
  }

  Object.assign(job, data);
  return job;
}

function completeJob(jobId, rowsExported) {
  const job = updateJobStatus(jobId, JobStatus.COMPLETED, { rowsExported });
  logger.info({
    jobId,
    rowsExported,
    duration: job.duration,
    consumerId: job.consumerId,
    exportType: job.exportType,
  }, 'Export job completed');
  return job;
}

function failJob(jobId, error) {
  const job = updateJobStatus(jobId, JobStatus.FAILED, {
    error: error.message || error.toString(),
  });
  logger.error({
    jobId,
    error,
    consumerId: job.consumerId,
    exportType: job.exportType,
  }, 'Export job failed');
  return job;
}

module.exports = {
  JobStatus,
  createJob,
  getJob,
  updateJobStatus,
  completeJob,
  failJob,
};
