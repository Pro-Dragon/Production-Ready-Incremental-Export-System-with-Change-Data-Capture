const fs = require('fs');
const path = require('path');
const { writeFullExportCSV, writeIncrementalExportCSV, writeDeltaExportCSV, OUTPUT_DIR } = require('../../src/utils/csv');

// Mock output directory
const testOutputDir = path.join(__dirname, '../test-output');

jest.mock('../../src/utils/csv', () => {
  const actual = jest.requireActual('../../src/utils/csv');
  return {
    ...actual,
    OUTPUT_DIR: testOutputDir,
  };
});

describe('CSV Writer', () => {
  beforeEach(() => {
    // Clean up test output directory
    if (fs.existsSync(testOutputDir)) {
      fs.rmSync(testOutputDir, { recursive: true });
    }
    fs.mkdirSync(testOutputDir, { recursive: true });
  });

  afterEach(() => {
    // Clean up
    if (fs.existsSync(testOutputDir)) {
      fs.rmSync(testOutputDir, { recursive: true });
    }
  });

  describe('writeFullExportCSV', () => {
    it('should write CSV file with correct headers', async () => {
      const records = [
        {
          id: 1,
          name: 'John Doe',
          email: 'john@example.com',
          created_at: '2025-01-01T00:00:00Z',
          updated_at: '2025-01-01T00:00:00Z',
          is_deleted: false,
        },
      ];

      const filepath = await writeFullExportCSV('test-full.csv', records);
      expect(fs.existsSync(filepath)).toBe(true);

      const content = fs.readFileSync(filepath, 'utf8');
      expect(content).toContain('id,name,email,created_at,updated_at,is_deleted');
      expect(content).toContain('1,John Doe,john@example.com');
    });

    it('should handle empty records', async () => {
      const filepath = await writeFullExportCSV('test-empty.csv', []);
      expect(fs.existsSync(filepath)).toBe(true);

      const content = fs.readFileSync(filepath, 'utf8');
      expect(content).toContain('id,name,email,created_at,updated_at,is_deleted');
    });
  });

  describe('writeDeltaExportCSV', () => {
    it('should add operation column correctly', async () => {
      const records = [
        {
          id: 1,
          name: 'Jane Doe',
          email: 'jane@example.com',
          created_at: '2025-01-01T00:00:00Z',
          updated_at: '2025-01-02T00:00:00Z',
          is_deleted: false,
        },
      ];

      const filepath = await writeDeltaExportCSV('test-delta.csv', records);
      expect(fs.existsSync(filepath)).toBe(true);

      const content = fs.readFileSync(filepath, 'utf8');
      expect(content).toContain('operation,id,name,email,created_at,updated_at,is_deleted');
      expect(content).toContain('UPDATE');
    });

    it('should mark deleted records as DELETE operation', async () => {
      const records = [
        {
          id: 2,
          name: 'Deleted User',
          email: 'deleted@example.com',
          created_at: '2025-01-01T00:00:00Z',
          updated_at: '2025-01-03T00:00:00Z',
          is_deleted: true,
        },
      ];

      const filepath = await writeDeltaExportCSV('test-delta-delete.csv', records);
      const content = fs.readFileSync(filepath, 'utf8');
      expect(content).toContain('DELETE');
    });

    it('should mark new records as INSERT operation', async () => {
      const records = [
        {
          id: 3,
          name: 'New User',
          email: 'new@example.com',
          created_at: '2025-01-04T00:00:00Z',
          updated_at: '2025-01-04T00:00:00Z',
          is_deleted: false,
        },
      ];

      const filepath = await writeDeltaExportCSV('test-delta-insert.csv', records);
      const content = fs.readFileSync(filepath, 'utf8');
      expect(content).toContain('INSERT');
    });
  });
});
