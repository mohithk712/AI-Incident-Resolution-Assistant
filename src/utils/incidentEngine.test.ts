import assert from 'node:assert/strict';
import test from 'node:test';

import {
  analyzeLogs,
  buildEvidenceList,
  buildSolutionSourceLabel,
  calculatePriority,
  calculateWeightedConfidence,
  checkEscalationTriggers,
  classifyTicketLocal,
  evaluateEscalation,
  extractBestHistoricalResolution,
  formatSteps,
  parseLogs,
  preprocessText,
  retrieveSimilarIncidents,
  routeEscalationLevel,
  runLocalIncidentPipeline,
} from './incidentEngine';

test('preprocessText normalizes case, punctuation, stopwords, and empty input', () => {
  assert.equal(preprocessText(''), '');
  const cleaned = preprocessText('Cannot connect to VPN!!! Error #404');
  assert.ok(cleaned.includes('vpn'));
  assert.ok(!cleaned.includes('!'));
  assert.ok(!cleaned.includes('#'));
});

test('classifyTicketLocal predicts accurate categories for canonical tickets', () => {
  assert.equal(classifyTicketLocal('Cannot connect to VPN after update').category, 'Network');
  assert.equal(classifyTicketLocal('Database queries running slow on reporting cluster').category, 'Database');
  assert.equal(classifyTicketLocal('Email not syncing on Outlook outbox').category, 'Email');
  assert.equal(classifyTicketLocal('Unable to login to employee portal via LDAP').category, 'Authentication');
  assert.equal(classifyTicketLocal('Laptop screen flickering on external monitor').category, 'Hardware');
});

test('parseLogs and analyzeLogs handle structured, unstructured, recurring errors, and CRITICAL ranking', () => {
  const sample = [
    '2024-01-15 09:23:11 INFO  Application started successfully',
    '2024-01-15 09:24:33 WARNING  High memory usage detected: 87%',
    '2024-01-15 09:25:01 ERROR  VPN handshake failed: authentication error',
    'ERROR: VPN handshake failed: authentication error',
    '2024-01-15 09:28:10 CRITICAL  System out of memory: OOM killer activated',
  ].join('\n');

  const parsed = parseLogs(sample);
  assert.equal(parsed.length, 5);
  assert.equal(parsed[0].log_level, 'INFO');
  assert.equal(parsed[3].log_level, 'ERROR');

  const analysis = analyzeLogs(sample);
  assert.equal(analysis.total_entries, 5);
  assert.equal(analysis.summary.CRITICAL, 1);
  assert.equal(analysis.summary.ERROR, 2);
  assert.equal(analysis.summary.WARNING, 1);
  assert.deepEqual(analysis.recurring_errors, ['VPN handshake failed: authentication error']);
  assert.equal(analysis.top_issue, 'System out of memory: OOM killer activated');
  assert.equal(analysis.ranked_issues[0].level, 'CRITICAL');
});

test('retrieveSimilarIncidents returns ranked top-k matches', () => {
  const matches = retrieveSimilarIncidents('Database queries running slow on reporting dashboards', 5, 'Database');
  assert.ok(matches.length > 0 && matches.length <= 5);
  assert.equal(matches[0].category, 'Database');
  assert.ok(matches[0].similarity_score >= 0.7);
});

test('calculateWeightedConfidence applies 0.40/0.30/0.30 weighting and labels accurately', () => {
  const logs = analyzeLogs('2024-01-15 09:25:01 ERROR VPN handshake failed: authentication error');
  const similar = [
    {
      incident_id: 'I1001',
      incident_description: 'VPN handshake failed authentication timeout',
      root_cause: 'VPN authentication service down',
      resolution: 'Restart VPN auth service',
      category: 'Network',
      similarity_score: 0.91,
    },
  ];
  const high = calculateWeightedConfidence(similar, logs, 0.9);
  assert.ok(high.confidence >= 0.8);
  assert.equal(high.confidence_label, 'High');

  const low = calculateWeightedConfidence([], analyzeLogs(''), 0.4);
  assert.ok(low.confidence < 0.6);
  assert.equal(low.confidence_label, 'Low');
});

test('solution utilities extract best resolution, format steps, and label provenance tiers', () => {
  const { resolution, topSimilarity } = extractBestHistoricalResolution([
    { incident_id: '1', incident_description: '', root_cause: '', resolution: 'Fix A', category: 'Network', similarity_score: 0.62 },
    { incident_id: '2', incident_description: '', root_cause: '', resolution: 'Restart VPN auth', category: 'Network', similarity_score: 0.91 },
  ]);
  assert.equal(resolution, 'Restart VPN auth');
  assert.equal(topSimilarity, 0.91);

  assert.equal(buildSolutionSourceLabel(0.91), 'Historical incident match + log synthesis');
  assert.equal(buildSolutionSourceLabel(0.72), 'Partial historical match + log synthesis');
  assert.equal(buildSolutionSourceLabel(0.42), 'Direct log analysis');

  const steps = formatSteps('1. SSH into host\n2. Restart daemon\n3. Verify status');
  assert.deepEqual(steps, ['Step 1: SSH into host', 'Step 2: Restart daemon', 'Step 3: Verify status']);
});

test('escalation triggers, L1/L2/L3 routing, priority, and non-escalation case work accurately', () => {
  const oneMatch = [
    { incident_id: '1', incident_description: '', root_cause: '', resolution: '', category: 'Network', similarity_score: 0.9 },
  ];

  // All 4 trigger conditions
  assert.equal(checkEscalationTriggers({ confidence: 0.65, confidenceLabel: 'Medium', criticalIssues: [], similarIncidents: oneMatch }).triggered, true);
  assert.equal(checkEscalationTriggers({ confidence: 0.85, confidenceLabel: 'Low', criticalIssues: [], similarIncidents: oneMatch }).triggered, true);
  assert.equal(checkEscalationTriggers({ confidence: 0.9, confidenceLabel: 'High', criticalIssues: ['OOM'], similarIncidents: oneMatch }).triggered, true);
  assert.equal(checkEscalationTriggers({ confidence: 0.9, confidenceLabel: 'High', criticalIssues: [], similarIncidents: [] }).triggered, true);

  // L1 / L2 / L3 routing
  assert.deepEqual(routeEscalationLevel(0.75, 'Email', []), { escalation_level: 'L1', assigned_team: 'IT Helpdesk' });
  assert.deepEqual(routeEscalationLevel(0.65, 'Network', []), { escalation_level: 'L2', assigned_team: 'Network Engineering' });
  assert.deepEqual(routeEscalationLevel(0.42, 'Application', []), { escalation_level: 'L3', assigned_team: 'Senior Engineering + Management' });
  assert.equal(calculatePriority(0.9, ['OOM'], oneMatch), 'Critical');

  // Non-escalation case
  const nonEsc = evaluateEscalation({
    ticket: 'VPN timeout',
    category: 'Network',
    logAnalysis: analyzeLogs('2024-01-15 09:25:01 ERROR VPN timeout'),
    rootCause: 'VPN auth service down',
    confidence: 0.9,
    confidenceLabel: 'High',
    evidence: buildEvidenceList(analyzeLogs('2024-01-15 09:25:01 ERROR VPN timeout'), oneMatch),
    similarIncidents: oneMatch,
  });
  assert.deepEqual(nonEsc, { status: 'Resolved', escalation_required: false });
});

test('criticality verifier filters false positives and self-recovered transient errors', () => {
  const nominalLogs = [
    '2024-01-15 16:00:01 INFO  Checkout API error handler initialized',
    '2024-01-15 16:00:12 ERROR Transient connection timeout talking to upstream worker',
    '2024-01-15 16:00:19 INFO  Retry succeeded: connection restored and returned 200 OK',
    '2024-01-15 16:00:45 INFO  Healthcheck passed: 0 critical errors, 0 active faults',
    '2024-01-15 16:01:00 INFO  All services healthy, latency normalized at 42ms',
  ].join('\n');

  const analysis = analyzeLogs(nominalLogs, 'Monitoring paged on brief checkout alert');
  assert.equal(analysis.criticality.verdict, 'No Active Fault (Nominal)');
  assert.equal(analysis.criticality.is_critical, false);
  assert.equal(analysis.critical_issues.length, 0);
  assert.equal(analysis.errors.length, 0);
  assert.ok(analysis.criticality.false_positive_filtered.length >= 2);
  assert.ok(analysis.issue_summary.includes('No active errors or critical failures'));

  const report = runLocalIncidentPipeline({
    ticket: 'Monitoring paged on brief checkout alert — verify if critical',
    logs: nominalLogs,
  });
  assert.equal(report.status, 'Resolved');
  assert.equal(report.escalation_required, false);
  assert.equal(report.log_summary.criticality?.verdict, 'No Active Fault (Nominal)');
  assert.ok(report.root_cause.toLowerCase().includes('no active system fault'));
});

test('criticality verifier detects sustained unrecovered error storms and fatal ERROR lines as Critical', () => {
  const stormLogs = [
    '2024-01-15 12:00:01 ERROR Upstream payment gateway returned 503 Service Unavailable',
    '2024-01-15 12:00:05 ERROR Upstream payment gateway returned 503 Service Unavailable',
    '2024-01-15 12:00:09 ERROR Upstream payment gateway returned 503 Service Unavailable',
  ].join('\n');

  const storm = analyzeLogs(stormLogs, 'Payment checkout failing with 503 errors');
  assert.equal(storm.criticality.verdict, 'Critical');
  assert.equal(storm.criticality.is_critical, true);
  assert.ok(storm.criticality.severity_score >= 70);
  assert.ok(storm.issue_summary.includes('3x'));

  const unprefixedFatal = analyzeLogs(
    '2024-01-15 12:01:00 ERROR Kernel panic - not syncing: VFS unable to mount root fs'
  );
  assert.equal(unprefixedFatal.criticality.verdict, 'Critical');
  assert.equal(unprefixedFatal.criticality.is_critical, true);

  const softNoise = analyzeLogs(
    '2024-01-15 12:02:00 CRITICAL Deprecation notice: legacy flag will be removed in v4'
  );
  assert.equal(softNoise.criticality.verdict, 'Non-Critical');
  assert.equal(softNoise.criticality.is_critical, false);
  assert.ok(softNoise.criticality.false_positive_filtered.length >= 1);
});

test('runLocalIncidentPipeline summarizes actual logs and routes Critical vs Non-Critical accurately', () => {
  const nonCritical = runLocalIncidentPipeline({
    ticket: 'Database queries running slow across reporting dashboards',
    logs: [
      '2024-01-15 10:12:04 INFO  Reporting batch started',
      '2024-01-15 10:12:48 WARNING Connection pool utilization at 94% on pgbouncer',
      '2024-01-15 10:13:15 ERROR Connection pool exhausted: database queries waiting for idle session',
    ].join('\n'),
  });
  assert.equal(nonCritical.log_summary.criticality?.verdict, 'Non-Critical');
  assert.equal(nonCritical.status, 'Resolved');
  assert.equal(nonCritical.escalation_required, false);
  assert.ok(nonCritical.log_summary.issue_summary?.includes('Connection pool exhausted'));
  assert.ok(nonCritical.root_cause.includes('Connection pool exhausted'));
  assert.ok(nonCritical.steps.length >= 3);

  const critical = runLocalIncidentPipeline({
    ticket: 'VPN not connecting after update',
    logs: '2024-01-15 09:28:10 CRITICAL System out of memory: OOM killer activated',
  });
  assert.equal(critical.log_summary.criticality?.verdict, 'Critical');
  assert.equal(critical.status, 'Escalated');
  assert.equal(critical.escalation_required, true);
  assert.equal(critical.escalation_details?.escalation_level, 'L3');
});
