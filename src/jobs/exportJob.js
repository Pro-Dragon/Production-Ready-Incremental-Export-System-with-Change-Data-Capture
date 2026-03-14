const logger = require('../logger');
const db = require('../db');
const { writeFullExportCSV, writeIncrementalExportCSV, writeDeltaExportCSV } = require('../utils/csv');
const { completeJob, failJob } = require('../utils/jobManager');

async function executeFullExport(jobId, consumerId) {
  try {
    logger.info({ jobId, consumerId, exportType: 'full' }, 'Starting full export job');

    // Fetch all non-deleted users
    const users = await db.getUsersForFullExport();

    if (users.length === 0) {
      await completeJob(jobId, 0);
      await db.upsertWatermark(consumerId, new Date());
      return;
    }

    // Generate filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `full_${consumerId}_${timestamp}.csv`;

    // Write CSV file
    await writeFullExportCSV(filename, users);

    // Update watermark to the latest updated_at timestamp
    const maxUpdatedAt = await db.getMaxUpdatedAt(users.map((u) => u.id));
    await db.upsertWatermark(consumerId, maxUpdatedAt);

    // Complete job
    await completeJob(jobId, users.length);
  } catch (error) {
    await failJob(jobId, error);
    throw error;
  }
}

async function executeIncrementalExport(jobId, consumerId) {
  try {
    logger.info({ jobId, consumerId, exportType: 'incremental' }, 'Starting incremental export job');

    // Get the watermark for this consumer
    const watermark = await db.getWatermark(consumerId);

    if (!watermark) {
      // No watermark exists - fetch all non-deleted users
      const users = await db.getUsersForFullExport();

      if (users.length === 0) {
        await completeJob(jobId, 0);
        await db.upsertWatermark(consumerId, new Date());
        return;
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `incremental_${consumerId}_${timestamp}.csv`;

      await writeIncrementalExportCSV(filename, users);

      const maxUpdatedAt = await db.getMaxUpdatedAt(users.map((u) => u.id));
      await db.upsertWatermark(consumerId, maxUpdatedAt);

      await completeJob(jobId, users.length);
    } else {
      // Fetch only changed records since last export
      const users = await db.getUsersForIncrementalExport(watermark.last_exported_at);

      if (users.length === 0) {
        await completeJob(jobId, 0);
        return;
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `incremental_${consumerId}_${timestamp}.csv`;

      await writeIncrementalExportCSV(filename, users);

      const maxUpdatedAt = await db.getMaxUpdatedAt(users.map((u) => u.id));
      await db.upsertWatermark(consumerId, maxUpdatedAt);

      await completeJob(jobId, users.length);
    }
  } catch (error) {
    await failJob(jobId, error);
    throw error;
  }
}

async function executeDeltaExport(jobId, consumerId) {
  try {
    logger.info({ jobId, consumerId, exportType: 'delta' }, 'Starting delta export job');

    // Get the watermark for this consumer
    const watermark = await db.getWatermark(consumerId);

    if (!watermark) {
      // No watermark exists - fetch all users (including deleted)
      const users = await db.getUsersForDeltaExport(new Date('1900-01-01'));

      if (users.length === 0) {
        await completeJob(jobId, 0);
        await db.upsertWatermark(consumerId, new Date());
        return;
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `delta_${consumerId}_${timestamp}.csv`;

      await writeDeltaExportCSV(filename, users);

      const maxUpdatedAt = await db.getMaxUpdatedAt(users.map((u) => u.id));
      await db.upsertWatermark(consumerId, maxUpdatedAt);

      await completeJob(jobId, users.length);
    } else {
      // Fetch all changed records since last export (including deleted)
      const users = await db.getUsersForDeltaExport(watermark.last_exported_at);

      if (users.length === 0) {
        await completeJob(jobId, 0);
        return;
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `delta_${consumerId}_${timestamp}.csv`;

      await writeDeltaExportCSV(filename, users);

      const maxUpdatedAt = await db.getMaxUpdatedAt(users.map((u) => u.id));
      await db.upsertWatermark(consumerId, maxUpdatedAt);

      await completeJob(jobId, users.length);
    }
  } catch (error) {
    await failJob(jobId, error);
    throw error;
  }
}

module.exports = {
  executeFullExport,
  executeIncrementalExport,
  executeDeltaExport,
};
