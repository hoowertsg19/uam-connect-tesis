#!/usr/bin/env node
'use strict';
try {
 const fs = require('node:fs');
 const row = JSON.parse(fs.readFileSync(process.env.WORKER_HEARTBEAT_PATH || '/data/journal/notification-worker.json', 'utf8'));
 const age = Date.now() - Date.parse(row.checkedAt);
 if (row.schemaVersion !== 1 || row.healthy !== true || !Number.isFinite(age) || age < -5000 || age > 90000) process.exit(1);
} catch { process.exit(1); }
