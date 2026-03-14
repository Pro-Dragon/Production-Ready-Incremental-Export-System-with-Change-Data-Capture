const fs = require('fs');
const path = require('path');
const { createObjectCsvWriter } = require('csv-writer');
const logger = require('../logger');

const OUTPUT_DIR = process.env.EXPORT_OUTPUT_DIR || './output';

// Ensure output directory exists
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

async function writeFullExportCSV(filename, records) {
  return writeCSV(filename, records, [
    { id: 'id', title: 'id' },
    { id: 'name', title: 'name' },
    { id: 'email', title: 'email' },
    { id: 'created_at', title: 'created_at' },
    { id: 'updated_at', title: 'updated_at' },
    { id: 'is_deleted', title: 'is_deleted' },
  ]);
}

async function writeIncrementalExportCSV(filename, records) {
  return writeFullExportCSV(filename, records);
}

async function writeDeltaExportCSV(filename, records) {
  // Add operation column to records
  const recordsWithOperation = records.map((record) => ({
    ...record,
    operation: determineOperation(record),
  }));

  return writeCSV(filename, recordsWithOperation, [
    { id: 'operation', title: 'operation' },
    { id: 'id', title: 'id' },
    { id: 'name', title: 'name' },
    { id: 'email', title: 'email' },
    { id: 'created_at', title: 'created_at' },
    { id: 'updated_at', title: 'updated_at' },
    { id: 'is_deleted', title: 'is_deleted' },
  ]);
}

function determineOperation(record) {
  if (record.is_deleted) {
    return 'DELETE';
  }
  // Compare timestamps - if they're equal, it's an insert
  if (new Date(record.created_at).getTime() === new Date(record.updated_at).getTime()) {
    return 'INSERT';
  }
  return 'UPDATE';
}

async function writeCSV(filename, records, headers) {
  return new Promise((resolve, reject) => {
    const filepath = path.join(OUTPUT_DIR, filename);

    const csvWriter = createObjectCsvWriter({
      path: filepath,
      header: headers,
      encoding: 'utf8',
    });

    csvWriter
      .writeRecords(records)
      .then(() => {
        logger.info({ filepath, recordCount: records.length }, 'CSV file written successfully');
        resolve(filepath);
      })
      .catch((error) => {
        logger.error({ error, filepath }, 'Failed to write CSV file');
        reject(error);
      });
  });
}

function getOutputFilePath(filename) {
  return path.join(OUTPUT_DIR, filename);
}

function fileExists(filename) {
  return fs.existsSync(path.join(OUTPUT_DIR, filename));
}

module.exports = {
  writeFullExportCSV,
  writeIncrementalExportCSV,
  writeDeltaExportCSV,
  getOutputFilePath,
  fileExists,
  OUTPUT_DIR,
};
