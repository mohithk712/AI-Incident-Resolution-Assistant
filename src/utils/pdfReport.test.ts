import assert from 'node:assert/strict';
import test from 'node:test';

import { INITIAL_SEED_REPORTS } from '../data/knowledgeBase';
import { buildIncidentReportPdfBytes } from './pdfReport';

test('buildIncidentReportPdfBytes generates valid PDF bytes for Resolved and Escalated reports', () => {
  for (const report of INITIAL_SEED_REPORTS) {
    const bytes = buildIncidentReportPdfBytes(report);
    assert.ok(bytes instanceof Uint8Array);
    assert.ok(bytes.length > 1000, `Expected PDF > 1KB for ${report.report_id}`);
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    assert.equal(header, '%PDF-', 'Output must start with valid %PDF- header');
  }
});
