const express = require('express');
const router = express.Router();
const logger = require('../logger');
const db = require('../db');
const { createJob, getJob } = require('../utils/jobManager');
const { executeFullExport, executeIncrementalExport, executeDeltaExport } = require('../jobs/exportJob');

// Middleware to extract and validate consumer ID
const consumerIdMiddleware = (req, res, next) => {
  const consumerId = req.headers['x-consumer-id'];
  if (!consumerId) {
    return res.status(400).json({
      error: 'Missing X-Consumer-ID header',
    });
  }
  req.consumerId = consumerId;
  next();
};

// POST /exports/full - Full export
router.post('/full', consumerIdMiddleware, (req, res) => {
  const { consumerId } = req;

  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outputFilename = `full_${consumerId}_${timestamp}.csv`;
    const job = createJob(consumerId, 'full', outputFilename);

    logger.info({
      jobId: job.jobId,
      consumerId,
      exportType: 'full',
    }, 'Export job started');

    res.status(202).json({
      jobId: job.jobId,
      status: 'started',
      exportType: 'full',
      outputFilename,
    });

    // Execute export in background
    setImmediate(async () => {
      try {
        await executeFullExport(job.jobId, consumerId);
      } catch (error) {
        logger.error({ error, jobId: job.jobId }, 'Unexpected error in background export');
      }
    });
  } catch (error) {
    logger.error({ error, consumerId }, 'Failed to initiate full export');
    res.status(500).json({ error: 'Failed to initiate export' });
  }
});

// POST /exports/incremental - Incremental export
router.post('/incremental', consumerIdMiddleware, (req, res) => {
  const { consumerId } = req;

  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outputFilename = `incremental_${consumerId}_${timestamp}.csv`;
    const job = createJob(consumerId, 'incremental', outputFilename);

    logger.info({
      jobId: job.jobId,
      consumerId,
      exportType: 'incremental',
    }, 'Export job started');

    res.status(202).json({
      jobId: job.jobId,
      status: 'started',
      exportType: 'incremental',
      outputFilename,
    });

    // Execute export in background
    setImmediate(async () => {
      try {
        await executeIncrementalExport(job.jobId, consumerId);
      } catch (error) {
        logger.error({ error, jobId: job.jobId }, 'Unexpected error in background export');
      }
    });
  } catch (error) {
    logger.error({ error, consumerId }, 'Failed to initiate incremental export');
    res.status(500).json({ error: 'Failed to initiate export' });
  }
});

// POST /exports/delta - Delta export
router.post('/delta', consumerIdMiddleware, (req, res) => {
  const { consumerId } = req;

  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outputFilename = `delta_${consumerId}_${timestamp}.csv`;
    const job = createJob(consumerId, 'delta', outputFilename);

    logger.info({
      jobId: job.jobId,
      consumerId,
      exportType: 'delta',
    }, 'Export job started');

    res.status(202).json({
      jobId: job.jobId,
      status: 'started',
      exportType: 'delta',
      outputFilename,
    });

    // Execute export in background
    setImmediate(async () => {
      try {
        await executeDeltaExport(job.jobId, consumerId);
      } catch (error) {
        logger.error({ error, jobId: job.jobId }, 'Unexpected error in background export');
      }
    });
  } catch (error) {
    logger.error({ error, consumerId }, 'Failed to initiate delta export');
    res.status(500).json({ error: 'Failed to initiate export' });
  }
});

// GET /exports/watermark - Get watermark for consumer
router.get('/watermark', consumerIdMiddleware, async (req, res) => {
  const { consumerId } = req;

  try {
    const watermark = await db.getWatermark(consumerId);

    if (!watermark) {
      return res.status(404).json({
        error: 'No watermark found for this consumer',
      });
    }

    res.json({
      consumerId: watermark.consumer_id,
      lastExportedAt: watermark.last_exported_at,
    });
  } catch (error) {
    logger.error({ error, consumerId }, 'Failed to get watermark');
    res.status(500).json({ error: 'Failed to get watermark' });
  }
});

// GET /exports/jobs/:jobId - Get job status
router.get('/jobs/:jobId', (req, res) => {
  const { jobId } = req.params;

  try {
    const job = getJob(jobId);

    if (!job) {
      return res.status(404).json({
        error: 'Job not found',
      });
    }

    res.json({
      jobId: job.jobId,
      status: job.status,
      exportType: job.exportType,
      outputFilename: job.outputFilename,
      rowsExported: job.rowsExported,
      error: job.error,
      createdAt: job.createdAt,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      duration: job.duration,
    });
  } catch (error) {
    logger.error({ error, jobId }, 'Failed to get job status');
    res.status(500).json({ error: 'Failed to get job status' });
  }
});

module.exports = router;
