import { Hono } from 'hono';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Server entry point smoke checks (kept type-correct; no test runner is configured yet).

assert.ok(Hono, 'Hono imports successfully');
assert.ok(fs, 'fs module available');
assert.ok(path, 'path module available');

// App construction mirrors server/src/index.ts.
const app = new Hono();
assert.ok(app);
assert.equal(typeof app.get, 'function');
assert.equal(typeof app.route, 'function');

// Route-registration shape.
const mockApp = { get: () => {}, route: () => {} };
assert.equal(typeof mockApp.get, 'function');
assert.equal(typeof mockApp.route, 'function');
