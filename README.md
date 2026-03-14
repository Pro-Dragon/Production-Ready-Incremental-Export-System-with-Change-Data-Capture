# Production-Ready Incremental Export System with Change Data Capture

A containerized backend service that implements Change Data Capture (CDC) principles to efficiently synchronize large datasets. The system supports full, incremental, and delta exports with watermarking for stateful processing.

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Features](#features)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [API Endpoints](#api-endpoints)
- [Database Schema](#database-schema)
- [Export Logic](#export-logic)
- [Testing](#testing)
- [Development](#development)
- [Troubleshooting](#troubleshooting)

## Overview

This system addresses the challenge of efficiently exporting large datasets from a production database to downstream consumers (data warehouses, search indexes, or other services). Rather than exporting all data on every request, which is inefficient and costly, this system implements:

- **Full Export**: Initial export of all non-deleted records
- **Incremental Export**: Export only records that have been updated since the last export
- **Delta Export**: Incremental export with operation tracking (INSERT, UPDATE, DELETE)
- **Watermarking**: Tracks the `last_exported_at` timestamp per consumer to enable efficient incremental syncs

## Architecture

### System Components

```
┌─────────────────────────────────────────────┐
│         API Client (Consumer)               │
└─────────────────┬───────────────────────────┘
                  │
┌─────────────────▼───────────────────────────┐
│    Express.js REST API Server               │
│  ┌─────────────────────────────────────┐   │
│  │  Health Check Endpoint              │   │
│  │  Export Endpoints (Full/Inc/Delta)  │   │
│  │  Watermark Endpoint                 │   │
│  └─────────────────────────────────────┘   │
└─────────────────┬───────────────────────────┘
                  │
┌─────────────────▼───────────────────────────┐
│    Background Job Processor                 │
│  ┌─────────────────────────────────────┐   │
│  │  Query Executor                     │   │
│  │  CSV Writer                         │   │
│  │  Watermark Updater                  │   │
│  └─────────────────────────────────────┘   │
└─────────────────┬───────────────────────────┘
          ┌───────┴────────┐
          │                │
┌─────────▼────┐   ┌──────▼──────────┐
│ PostgreSQL   │   │  Output Volume  │
│  Database    │   │  (CSV Files)    │
└──────────────┘   └─────────────────┘
```

### Key Design Decisions

1. **Asynchronous Processing**: Export endpoints return a 202 Accepted response immediately and process exports in the background, avoiding request timeouts on large datasets.

2. **Watermarking**: Each consumer maintains a `last_exported_at` watermark. Incremental exports query only records with `updated_at > last_exported_at`, ensuring no data loss or duplication.

3. **Atomic Updates**: The watermark is updated only after a successful export, preventing loss of export progress on job failure.

4. **Soft Deletes**: The system respects the `is_deleted` flag, excluding soft-deleted records from incremental/full exports but including them in delta exports for proper synchronization.

5. **Indexed Queries**: The `updated_at` column is indexed to optimize range queries on large tables.

## Features

- ✅ **Docker & Docker Compose**: Single-command containerized deployment
- ✅ **Automatic Database Seeding**: 100,000+ realistic test records on startup
- ✅ **RESTful API**: Clean, stateless API with standard HTTP semantics
- ✅ **Async Jobs**: Background processing with immediate response confirmation
- ✅ **Watermarking**: Per-consumer tracking of export progress
- ✅ **CDC Operations**: Track INSERT, UPDATE, DELETE operations in delta exports
- ✅ **CSV Exports**: Standard CSV output format for easy integration
- ✅ **Structured Logging**: JSON logs for easy parsing and monitoring
- ✅ **Comprehensive Testing**: 70%+ code coverage with unit and integration tests
- ✅ **Health Checks**: Database and service health monitoring

## Quick Start

### Prerequisites

- Docker
- Docker Compose (included with Docker Desktop)
- Node.js 18+ (for local development)
- PostgreSQL client tools (optional, for manual database inspection)

### 1. Clone and Prepare

```bash
git clone <repository-url>
cd cdc-export-system
cp .env.example .env
```

### 2. Start Services

```bash
docker-compose up --build
```

This command will:
- Build the Node.js application image
- Start the PostgreSQL database
- Wait for database to be healthy (via healthcheck)
- Start the application server
- Seed the database with 100,000+ test records

Expected output:
```
app         | Server started successfully port=8080
```

### 3. Verify Setup

```bash
# Health check
curl http://localhost:8080/health

# Expected response:
{
  "status": "ok",
  "timestamp": "2025-01-15T10:30:45.123Z"
}
```

### 4. Trigger an Export

```bash
# Request full export
curl -X POST http://localhost:8080/exports/full \
  -H "X-Consumer-ID: my-consumer-1"

# Expected response (202 Accepted):
{
  "jobId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "status": "started",
  "exportType": "full",
  "outputFilename": "full_my-consumer-1_2025-01-15T10-30-45-123Z.csv"
}
```

### 5. Check Job Status

```bash
curl http://localhost:8080/exports/jobs/a1b2c3d4-e5f6-7890-abcd-ef1234567890

# Expected response (after job completes):
{
  "jobId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "status": "completed",
  "exportType": "full",
  "outputFilename": "full_my-consumer-1_2025-01-15T10-30-45-123Z.csv",
  "rowsExported": 118800,
  "error": null,
  "createdAt": "2025-01-15T10:30:45.123Z",
  "startedAt": "2025-01-15T10:30:45.125Z",
  "completedAt": "2025-01-15T10:31:02.456Z",
  "duration": 17331
}
```

### 6. Access Export Files

Export files are written to the `./output` directory (mounted in Docker):

```bash
# View available files
ls -lah output/

# Count rows in export (excluding header)
wc -l output/full_my-consumer-1_*.csv
```

## Configuration

### Environment Variables

All configuration is managed via environment variables. See `.env.example` for the complete list:

| Variable | Default | Description |
|----------|---------|-------------|
| `NODE_ENV` | `production` | Environment (production/development/test) |
| `PORT` | `8080` | Port for REST API server |
| `DATABASE_URL` | `postgresql://...` | PostgreSQL connection string |
| `DB_HOST` | `db` | Database hostname |
| `DB_PORT` | `5432` | Database port |
| `DB_USER` | `user` | Database username |
| `DB_PASSWORD` | `password` | Database password |
| `DB_NAME` | `mydatabase` | Database name |
| `EXPORT_OUTPUT_DIR` | `/app/output` | Directory for CSV exports |
| `EXPORT_BATCH_SIZE` | `10000` | Batch size for processing (future use) |
| `LOG_LEVEL` | `info` | Logging level (debug/info/warn/error) |

### Docker Compose Configuration

The `docker-compose.yml` file defines:

- **app service**: Express.js application
- **db service**: PostgreSQL 15 database with:
  - Health checks every 10 seconds
  - Automatic schema initialization from `/docker-entrypoint-initdb.d`
  - Data persistence in named volume `postgres_data`
  - Automatic seeding on first start

## API Endpoints

### Health Check

```
GET /health
GET /
```

**Response**: `200 OK`
```json
{
  "status": "ok",
  "timestamp": "2025-01-15T10:30:45.123Z"
}
```

### Full Export

Exports all non-deleted records from the users table.

```
POST /exports/full
X-Consumer-ID: <consumer-identifier>
```

**Response**: `202 Accepted`
```json
{
  "jobId": "<uuid>",
  "status": "started",
  "exportType": "full",
  "outputFilename": "full_<consumer-id>_<timestamp>.csv"
}
```

**Behavior**:
1. Creates a background job
2. Queries all non-deleted users
3. Writes CSV file to `/app/output`
4. Updates watermark to the latest `updated_at` timestamp
5. Returns immediately

### Incremental Export

Exports records updated since the last export for this consumer.

```
POST /exports/incremental
X-Consumer-ID: <consumer-identifier>
```

**Response**: `202 Accepted`
```json
{
  "jobId": "<uuid>",
  "status": "started",
  "exportType": "incremental",
  "outputFilename": "incremental_<consumer-id>_<timestamp>.csv"
}
```

**Behavior**:
1. Retrieves the watermark for the consumer
2. If no watermark exists, performs a full export instead
3. If watermark exists, queries records where `updated_at > last_exported_at`
4. Excludes soft-deleted records (`is_deleted = TRUE`)
5. Updates watermark on successful completion

### Delta Export

Incremental export with operation tracking (INSERT/UPDATE/DELETE).

```
POST /exports/delta
X-Consumer-ID: <consumer-identifier>
```

**Response**: `202 Accepted`
```json
{
  "jobId": "<uuid>",
  "status": "started",
  "exportType": "delta",
  "outputFilename": "delta_<consumer-id>_<timestamp>.csv"
}
```

**CSV Output Format**:
```csv
operation,id,name,email,created_at,updated_at,is_deleted
INSERT,1,John Doe,john@example.com,2025-01-15T00:00:00Z,2025-01-15T00:00:00Z,false
UPDATE,2,Jane Doe,jane@example.com,2025-01-10T00:00:00Z,2025-01-15T10:00:00Z,false
DELETE,3,Old User,old@example.com,2025-01-01T00:00:00Z,2025-01-15T11:00:00Z,true
```

**Operation Determination**:
- `INSERT`: `created_at == updated_at` (record was just created)
- `UPDATE`: `created_at < updated_at` (record was modified)
- `DELETE`: `is_deleted = TRUE` (record was soft-deleted)

### Get Watermark

Retrieves the current watermark (last exported timestamp) for a consumer.

```
GET /exports/watermark
X-Consumer-ID: <consumer-identifier>
```

**Response on Success**: `200 OK`
```json
{
  "consumerId": "<consumer-id>",
  "lastExportedAt": "2025-01-15T10:30:45.123Z"
}
```

**Response if Not Found**: `404 Not Found`
```json
{
  "error": "No watermark found for this consumer"
}
```

### Get Job Status

Retrieves the status of an export job.

```
GET /exports/jobs/<jobId>
```

**Response**: `200 OK`
```json
{
  "jobId": "<uuid>",
  "status": "completed",
  "exportType": "full",
  "outputFilename": "full_my-consumer_2025-01-15T10-30-45-000Z.csv",
  "rowsExported": 118800,
  "error": null,
  "createdAt": "2025-01-15T10:30:45.123Z",
  "startedAt": "2025-01-15T10:30:45.125Z",
  "completedAt": "2025-01-15T10:31:02.456Z",
  "duration": 17331
}
```

**Status Values**: `started`, `completed`, `failed`

## Database Schema

### Users Table

```sql
CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_users_updated_at ON users(updated_at);
```

**Columns**:
- `id`: Unique user identifier
- `name`: User's full name
- `email`: User's email (must be unique)
- `created_at`: Timestamp of record creation
- `updated_at`: Timestamp of last update (used for CDC watermarking)
- `is_deleted`: Soft delete flag (true = deleted)

**Index**: `updated_at` is indexed to optimize incremental export queries.

### Watermarks Table

```sql
CREATE TABLE watermarks (
  id SERIAL PRIMARY KEY,
  consumer_id VARCHAR(255) NOT NULL UNIQUE,
  last_exported_at TIMESTAMP WITH TIME ZONE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
```

**Columns**:
- `id`: Watermark identifier
- `consumer_id`: Unique consumer identifier (e.g., API key, service name)
- `last_exported_at`: The `updated_at` value of the last exported record
- `updated_at`: When the watermark was last updated

**Constraints**: Each consumer has exactly one watermark entry (UNIQUE constraint on `consumer_id`).

## Export Logic

### Full Export Flow

```
1. POST /exports/full request arrives
2. Create job record (in-memory)
3. Return 202 Accepted immediately
4. ┌─ Background process ──────────────────────┐
5. │ 1. Query: SELECT * FROM users         │
6. │       WHERE is_deleted = FALSE         │
7. │ 2. Write to CSV file                  │
8. │ 3. UPDATE watermarks SET              │
9. │       last_exported_at = MAX(updated_at)│
10.│ 4. Mark job as completed              │
11.└───────────────────────────────────────┘
```

### Incremental Export Flow

```
1. POST /exports/incremental request
2. Create job, return 202 Accepted
3. ┌─ Background process ──────────────────────┐
4. │ 1. SELECT last_exported_at FROM        │
5. │       watermarks WHERE consumer_id=X   │
6. │ 2. If no watermark: do full export     │
7. │ 3. Else: Query WHERE updated_at > X    │
8. │       AND is_deleted = FALSE           │
9. │ 4. Write to CSV file                  │
10.│ 5. UPDATE watermarks SET               │
11.│       last_exported_at = MAX(updated_at)│
12.│ 6. Mark job as completed              │
13.└───────────────────────────────────────┘
```

### Atomicity Guarantee

The watermark is updated **only after** successful export completion. If the export job fails:
- No watermark update occurs
- The next export will re-export the same data
- No data loss

This ensures "at-least-once" delivery semantics.

## Testing

### Run All Tests

```bash
npm test
```

This command:
- Runs all unit and integration tests
- Generates a coverage report
- Exits with non-zero status if coverage < 70%

### Run Tests with Coverage Report

```bash
npm test -- --coverage
```

Output includes:
- Coverage percentages by file
- Uncovered lines/branches
- Coverage summary

### Run Integration Tests Only

```bash
npm run test:integration
```

### Run Tests in Watch Mode

During development, run tests in watch mode:

```bash
npm run test:watch
```

### Coverage Thresholds

The project enforces a minimum of **70% coverage** across:
- **Statements**: All code statements executed
- **Branches**: All if/else and conditional branches
- **Functions**: All functions called at least once
- **Lines**: All lines executed

Tests are configured in:
- `jest.config.js`: Jest configuration
- `tests/setup.js`: Test environment setup
- `tests/unit/`: Unit tests (modules in isolation)
- `tests/integration/`: Integration tests (API endpoints)

## Development

### Local Development Setup

```bash
# 1. Install dependencies
npm install

# 2. Start PostgreSQL (requires Docker)
docker-compose up -d db

# 3. Run migrations/seeding
npm run seed

# 4. Start development server
npm run dev
```

The development server uses `nodemon` for hot reloading.

### Project Structure

```
.
├── src/
│   ├── app.js                 # Main Express application
│   ├── db.js                  # Database connection and queries
│   ├── logger.js              # Structured logging (Pino)
│   ├── routes/
│   │   ├── health.js          # Health check endpoint
│   │   └── exports.js         # Export endpoints
│   ├── jobs/
│   │   └── exportJob.js       # Export job execution logic
│   └── utils/
│       ├── csv.js             # CSV writing utilities
│       └── jobManager.js      # In-memory job state management
├── tests/
│   ├── setup.js               # Jest configuration
│   ├── unit/
│   │   ├── jobManager.test.js # Job manager tests
│   │   └── csv.test.js        # CSV utilities tests
│   └── integration/
│       ├── health.test.js     # Health endpoint tests
│       └── exports.test.js    # Export endpoints tests
├── seeds/
│   └── 01-init-schema.sql    # Database schema and seeding SQL
├── output/                    # Export files directory (gitignored)
├── docker-compose.yml         # Service orchestration
├── Dockerfile                 # Application image
├── package.json               # Dependencies and scripts
├── .env.example               # Environment variable template
├── .gitignore                 # Git ignore rules
├── jest.config.js             # Jest testing configuration
└── README.md                  # This file
```

### Key Dependencies

- **express**: Web framework
- **pg**: PostgreSQL client
- **csv-writer**: CSV generation
- **uuid**: Job ID generation
- **pino**: Structured logging
- **jest**: Testing framework
- **supertest**: HTTP assertion library
- **dotenv**: Environment variable loading

## Troubleshooting

### Common Issues

#### "Cannot connect to database" error

```
Error: Connection refused at 127.0.0.1:5432
```

**Solution**:
```bash
# Ensure database service is running
docker-compose ps

# Check database logs
docker-compose logs db

# Restart services
docker-compose restart
```

#### "Port 8080 is already in use"

**Solution**:
```bash
# Change the port in docker-compose.yml
# Or kill the process using the port
lsof -ti:8080 | xargs kill -9
```

#### "Disk space full" (large exports)

**Solution**:
```bash
# Check available disk space
df -h

# Remove old export files
rm output/*.csv

# Increase volume size or cleanup strategy
```

#### "Tests fail with database not found"

**Solution**:
```bash
# Tests run against a mock database in-memory
# If tests expect a real database, set up test database:
docker-compose -f docker-compose.test.yml up -d

# Then run tests
npm test
```

#### "CSV export file is empty"

**Solution**:
```bash
# Check query results
docker exec <container-id> psql -U user -d mydatabase \
  -c "SELECT COUNT(*) FROM users WHERE is_deleted = FALSE;"

# Verify watermark query
docker exec <container-id> psql -U user -d mydatabase \
  -c "SELECT * FROM watermarks WHERE consumer_id = 'your-consumer';"
```

### Performance Optimization

For large exports (10M+ rows):

1. **Increase memory limits** in docker-compose.yml:
   ```yaml
   app:
     mem_limit: 2g
   ```

2. **Batch processing**: Modify `exportJob.js` to process records in batches

3. **Dedicated worker service**: Use a message queue (RabbitMQ/SQS) for extremely large exports

4. **Database optimizations**:
   - Add more indexes
   - Tune PostgreSQL settings
   - Consider partitioning the users table

### Debugging

#### Enable debug logging

```bash
LOG_LEVEL=debug npm start
```

#### Connect to database directly

```bash
# From host machine
docker exec -it cdc-export-system_db_1 psql -U user -d mydatabase

# Common queries
SELECT COUNT(*) FROM users;
SELECT COUNT(*) FROM users WHERE is_deleted = TRUE;
SELECT * FROM watermarks;
```

#### Monitor logs in real-time

```bash
docker-compose logs -f app
docker-compose logs -f db
```

## Production Considerations

### Deployment

1. **Health Checks**: API includes health check endpoints for load balancer health probes
2. **Graceful Shutdown**: Handles SIGTERM/SIGINT for clean database disconnection
3. **Error Handling**: All errors logged with context and traceability
4. **Security**: 
   - Use environment variables for secrets
   - Implement API key validation in production
   - Use HTTPS/TLS for external communication

### Scaling

For extremely large datasets:

1. **Horizontal scaling**: Run multiple app instances with load balancer
2. **Worker queue**: Offload exports to dedicated worker services
3. **Database sharding**: Partition users table by consumer
4. **Caching**: Cache watermarks in Redis for faster lookups
5. **Incremental batching**: Stream results instead of loading all in memory

### Monitoring

Key metrics to track:

- Export job duration (by consumer and type)
- CSV file sizes
- Database query performance
- Job success/failure rates
- Memory usage during large exports
- Watermark staleness (export lag)

## License

See LICENSE file for details.

## Support

For issues or questions, please refer to the troubleshooting section or contact the development team.
