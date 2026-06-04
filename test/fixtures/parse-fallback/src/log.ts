// FIXTURE: parses fine, no SDK import, but runs in the (stdio) server process.
// console.log MUST be flagged as an ERROR because the project is stdio
// (detected from the un-parseable sibling via raw-source fallback).
export function log(msg: string): void {
  console.log(msg);
}
