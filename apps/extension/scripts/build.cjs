'use strict';

const path = require('node:path');
const { buildCandidate } = require('./module-candidate.cjs');

buildCandidate(path.resolve(__dirname, '../dist')).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
