'use strict';

const fs = require('node:fs');

// Chrome creates the file before its contents are necessarily visible to the reader.
function readDevToolsPort(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  const match = /^(\d+)\r?\n/.exec(text);
  if (!match) return null;
  const port = Number(match[1]);
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : null;
}

module.exports = { readDevToolsPort };
