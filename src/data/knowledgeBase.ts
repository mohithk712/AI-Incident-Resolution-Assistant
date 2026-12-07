import type { DatasetEntry, FinalReport, ModelComparisonRow, SimilarIncident } from '../types/incident';

export const HISTORICAL_INCIDENTS: Omit<SimilarIncident, 'similarity_score'>[] = [
  {
    incident_id: 'I1001',
    incident_description: 'VPN timeout after office hours and system updates',
    root_cause: 'VPN authentication service down due to crashed auth daemon',
    resolution: 'Restart VPN auth service using systemctl restart vpn-auth and verify daemon health',
    category: 'Network',
  },
  {
    incident_id: 'I1002',
    incident_description: 'Database queries running slow across reporting dashboards',
    root_cause: 'Connection pool exhausted due to unclosed idle client sessions',
    resolution: 'Increase max DB connections in pgbouncer and terminate stale idle-in-transaction sessions',
    category: 'Database',
  },
  {
    incident_id: 'I1003',
    incident_description: 'Emails not delivered and stuck in Outlook outbox',
    root_cause: 'SMTP relay misconfigured after TLS policy update',
    resolution: 'Reconfigure SMTP relay settings with STARTTLS port 587 and flush mail queue',
    category: 'Email',
  },
  {
    incident_id: 'I1004',
    incident_description: 'Users cannot login to corporate employee portal',
    root_cause: 'LDAP server unreachable due to stopped slapd daemon',
    resolution: 'Restart LDAP service and verify bind connectivity across domain controllers',
    category: 'Authentication',
  },
  {
    incident_id: 'I1005',
    incident_description: 'API returning 500 internal server errors under traffic',
    root_cause: 'Memory leak in application worker causing OOM killer activation',
    resolution: 'Restart app server, increase container memory limits, and deploy memory leak hotfix',
    category: 'Application',
  },
  {
    incident_id: 'I1006',
    incident_description: 'DNS lookup failed for internal.company.com hosts',
    root_cause: 'CoreDNS forwarder cache corrupted after upstream resolver failover',
    resolution: 'Flush CoreDNS cache, restart DNS pods, and verify upstream resolver health',
    category: 'Network',
  },
  {
    incident_id: 'I1007',
    incident_description: 'SSL certificate expired for domain api.company.com',
    root_cause: 'Automated certbot renewal hook failed silently',
    resolution: 'Renew TLS certificate via certbot, reload Nginx reverse proxy, and enable expiry alerts',
    category: 'Network',
  },
  {
    incident_id: 'I1008',
    incident_description: 'Disk usage critical at 95% on database server /dev/sda1',
    root_cause: 'PostgreSQL WAL archive logs not purged after replica disconnect',
    resolution: 'Re-establish streaming replication, archive old WAL segments, and run pg_archivecleanup',
    category: 'Database',
  },
  {
    incident_id: 'I1009',
    incident_description: 'SSO MFA push notifications failing for remote users',
    root_cause: 'Expired OAuth signing certificate on identity provider',
    resolution: 'Rotate SAML/OAuth signing certificate and sync metadata with connected SaaS apps',
    category: 'Authentication',
  },
  {
    incident_id: 'I1010',
    incident_description: 'Laptop screen flickering and blackouts on external monitor',
    root_cause: 'Corrupted graphics driver and outdated USB-C dock firmware',
    resolution: 'Reinstall vendor GPU driver cleanly and flash latest Thunderbolt dock firmware',
    category: 'Hardware',
  },
  {
    incident_id: 'I1011',
    incident_description: 'Printer not found on corporate office network',
    root_cause: 'Print spooler service hung and DHCP lease expired for printer subnet',
    resolution: 'Assign static IP reservation to network printer and restart Print Spooler service',
    category: 'Network',
  },
  {
    incident_id: 'I1012',
    incident_description: 'Deadlock detected on orders table during peak checkout',
    root_cause: 'Concurrent transactions acquiring row locks in inconsistent order',
    resolution: 'Apply consistent lock ordering in checkout query and add composite index on orders(user_id, status)',
    category: 'Database',
  },
  {
    incident_id: 'I1013',
    incident_description: 'Calendar invites bouncing for external partner domains',
    root_cause: 'SPF and DKIM DNS records exceeded 10-lookup limit after migration',
    resolution: 'Consolidate SPF include statements and re-publish valid 2048-bit DKIM TXT key',
    category: 'Email',
  },
  {
    incident_id: 'I1014',
    incident_description: 'Active Directory account lockouts repeating after password change',
    root_cause: 'Cached credentials in mobile mail client and mapped network drives',
    resolution: 'Clear Windows Credential Manager cache, re-authenticate mobile clients, and unlock AD account',
    category: 'Authentication',
  },
  {
    incident_id: 'I1015',
    incident_description: 'Payment webhook returning 502 Bad Gateway errors',
    root_cause: 'Upstream worker thread pool saturated by slow third-party calls',
    resolution: 'Configure HTTP client timeouts, enable circuit breaker, and scale worker replicas',
    category: 'Application',
  },
  {
    incident_id: 'I1016',
    incident_description: 'Workstation overheating and sudden thermal shutdowns',
    root_cause: 'Blocked intake vents and dried thermal paste on CPU heatsink',
    resolution: 'Clean dust from chassis fans, replace thermal compound, and verify fan curve in BIOS',
    category: 'Hardware',
  },
  {
    incident_id: 'I1017',
    incident_description: 'DHCP pool exhausted preventing new laptops from getting IPs',
    root_cause: 'Short-lived guest devices holding 7-day leases on corporate VLAN',
    resolution: 'Reduce DHCP lease duration to 8 hours, expand subnet scope, and isolate guest VLAN',
    category: 'Network',
  },
  {
    incident_id: 'I1018',
    incident_description: 'MySQL read replica lagging behind primary by over 5 minutes',
    root_cause: 'Large unindexed bulk update running single-threaded SQL apply thread',
    resolution: 'Enable multi-threaded slave replication and batch bulk updates into smaller chunks',
    category: 'Database',
  },
  {
    incident_id: 'I1019',
    incident_description: 'Outlook desktop crashing when searching archived folders',
    root_cause: 'Corrupted OST local cache and broken Windows Search index',
    resolution: 'Rebuild Outlook OST cache file and reset Windows Search indexing catalog',
    category: 'Email',
  },
  {
    incident_id: 'I1020',
    incident_description: 'SAML assertion verification failed on HR portal login',
    root_cause: 'Clock skew exceeding 5 minutes between IdP and application server',
    resolution: 'Synchronize NTP time daemon (chronyd) across all authentication and app servers',
    category: 'Authentication',
  },
  {
    incident_id: 'I1023',
    incident_description: 'VPN handshake failed with authentication error after patch',
    root_cause: 'Updated OpenSSL cipher suite incompatible with legacy VPN client',
    resolution: 'Enable TLS 1.2/1.3 compatible cipher suite on VPN gateway and push client update',
    category: 'Network',
  },
  {
    incident_id: 'I1024',
    incident_description: 'Database connection refused on port 5432 after minor upgrade',
    root_cause: 'PostgreSQL service failed to bind due to stale postmaster.pid lockfile',
    resolution: 'Verify no stray postgres process, remove stale pid file, and restart postgresql service',
    category: 'Database',
  },
  {
    incident_id: 'I1025',
    incident_description: 'High memory usage alert followed by OOM killer termination',
    root_cause: 'Unbounded in-memory cache growing without LRU eviction policy',
    resolution: 'Configure bounded LRU cache with TTL eviction and restart affected application pods',
    category: 'Application',
  },
];

export const EXAMPLE_TICKETS = [
  {
    label: 'VPN not connecting',
    description: 'VPN not connecting after system update with repeated handshake timeouts',
    category: 'Auto-Detect',
    priority: 'High' as const,
    sampleLogs: `2024-01-15 09:23:11 INFO  VPN client update completed
2024-01-15 09:24:33 WARNING  High memory usage detected: 87%
2024-01-15 09:25:01 ERROR  Connection timeout: unable to reach VPN server
2024-01-15 09:25:45 ERROR  VPN handshake failed: authentication error
2024-01-15 09:28:10 CRITICAL  System out of memory: OOM killer activated`,
  },
  {
    label: 'Database queries slow',
    description: 'Database queries running slow across reporting dashboards during peak hours',
    category: 'Auto-Detect',
    priority: 'High' as const,
    sampleLogs: `2024-01-15 10:12:04 INFO  Reporting batch started
2024-01-15 10:12:48 WARNING  Connection pool utilization at 94% on pgbouncer
2024-01-15 10:13:15 ERROR  Connection pool exhausted: database queries waiting for idle session
2024-01-15 10:13:45 ERROR  Query timeout exceeded 30000ms on reporting_summary`,
  },
  {
    label: 'Cannot login to portal',
    description: 'Users cannot login to corporate employee portal after directory sync',
    category: 'Auto-Detect',
    priority: 'Critical' as const,
    sampleLogs: `2024-01-15 11:01:02 INFO  Auth gateway health probe started
2024-01-15 11:01:18 ERROR  Service unavailable: LDAP server not responding on port 636
2024-01-15 11:01:35 ERROR  User login bind failed: unable to reach LDAP directory`,
  },
  {
    label: 'Email not syncing',
    description: 'Emails not delivered and stuck in Outlook outbox after TLS policy change',
    category: 'Auto-Detect',
    priority: 'Medium' as const,
    sampleLogs: `2024-01-15 14:05:11 INFO  Exchange transport monitor running
2024-01-15 14:06:02 WARNING  Mail queue depth rising above 120 messages
2024-01-15 14:06:44 ERROR  SMTP relay authentication failed on STARTTLS port 587
2024-01-15 14:07:10 ERROR  Emails not delivered: Outlook outbox sync timeout`,
  },
  {
    label: 'False-positive / self-recovered alert',
    description: 'Monitoring paged on brief checkout latency alert — verify if critical',
    category: 'Auto-Detect',
    priority: 'Low' as const,
    sampleLogs: `2024-01-15 16:00:01 INFO  Checkout API error handler initialized
2024-01-15 16:00:12 ERROR  Transient connection timeout talking to upstream worker
2024-01-15 16:00:19 INFO  Retry succeeded: connection restored and returned 200 OK
2024-01-15 16:00:45 INFO  Healthcheck passed: 0 critical errors, 0 active faults
2024-01-15 16:01:00 INFO  All services healthy, latency normalized at 42ms`,
  },
];

export const SAMPLE_LOG_PRESETS = {
  critical: `2024-01-15 09:23:11 INFO  Application started successfully
2024-01-15 09:24:33 WARNING  High memory usage detected: 87%
2024-01-15 09:25:01 ERROR  Connection timeout: unable to reach database server
2024-01-15 09:25:45 ERROR  VPN handshake failed: authentication error
2024-01-15 09:26:30 ERROR  DNS lookup failed for host: internal.company.com
2024-01-15 09:27:00 WARNING  Disk usage at 91% on /dev/sda1
2024-01-15 09:28:10 CRITICAL  System out of memory: OOM killer activated`,
  nonCritical: `2024-01-15 10:12:04 INFO  Reporting batch started
2024-01-15 10:12:48 WARNING  Connection pool utilization at 94% on pgbouncer
2024-01-15 10:13:15 ERROR  Connection pool exhausted: database queries waiting for idle session
2024-01-15 10:13:45 ERROR  Query timeout exceeded 30000ms on reporting_summary`,
  nominal: `2024-01-15 16:00:01 INFO  Error handler initialized and monitoring active
2024-01-15 16:00:12 ERROR  Transient connection timeout to upstream worker
2024-01-15 16:00:19 INFO  Retry succeeded: connection restored and returned 200 OK
2024-01-15 16:00:45 INFO  Healthcheck passed: 0 critical errors, 0 active faults
2024-01-15 16:01:00 INFO  All services healthy, latency normalized at 42ms`,
};

export const DEFAULT_SAMPLE_LOGS = SAMPLE_LOG_PRESETS.critical;

export const PHASE_1_DATASETS: DatasetEntry[] = [
  {
    id: 'ds-1',
    useCase: 'IT Support Tickets',
    name: 'IT Service Ticket Classification Dataset',
    source: 'Kaggle',
    url: 'https://www.kaggle.com/datasets/adisongoh/it-service-ticket-classification-dataset',
    description:
      '47,837 real enterprise helpdesk ticket narratives categorized across 8 IT operations classes (Hardware, Access, Storage, HR Support, Purchase, Admin Rights, Internal Project, Miscellaneous).',
    columns: ['Document', 'Topic_group'],
    suitability:
      'Clean supervised benchmark tailored for Phase 2 TF-IDF + XGBoost/RandomForest/LightGBM multi-class ticket classification.',
  },
  {
    id: 'ds-2',
    useCase: 'IT Support Tickets',
    name: 'Customer Support Ticket Dataset',
    source: 'Kaggle',
    url: 'https://www.kaggle.com/datasets/suraj520/customer-support-ticket-dataset',
    description:
      'Multi-domain IT and SaaS support tickets capturing full ticket descriptions, types, priority tiers, status, and agent resolutions.',
    columns: ['Ticket ID', 'Ticket Subject', 'Ticket Description', 'Ticket Type', 'Ticket Priority', 'Resolution'],
    suitability:
      'Contains both labeled categories and free-text resolutions needed for supervised routing and RAG retrieval.',
    dualPurpose: 'Dual-Purpose: Ticket Classification (Phase 2) + Historical Resolution KB (Phase 3 & 6)',
  },
  {
    id: 'ds-3',
    useCase: 'IT Support Tickets',
    name: 'Multilingual IT Support Tickets (Tobi-Bueck)',
    source: 'Hugging Face',
    url: 'https://huggingface.co/datasets/Tobi-Bueck/customer-support-tickets',
    description:
      'Enterprise helpdesk messages paired with team routing queues, priority labels, multi-tag metadata, and complete resolution answers.',
    columns: ['subject', 'body', 'answer', 'type', 'queue', 'priority', 'language', 'tag_1..tag_8'],
    suitability:
      'Directly supports queue assignment benchmarking, priority calibration, and response synthesis testing.',
    dualPurpose: 'Dual-Purpose: Ticket Classification + Escalation Team Routing (Phase 7)',
  },
  {
    id: 'ds-4',
    useCase: 'Incident Management',
    name: 'Incident Management Process Enriched Event Log',
    source: 'UCI ML Repository',
    url: 'https://archive.ics.uci.edu/dataset/498/incident+management+process+enriched+event+log',
    description:
      '141,712 ServiceNow ITIL incident lifecycle events covering priority, urgency, impact, category, assignment group, reassignment counts, and SLA compliance.',
    columns: ['number', 'incident_state', 'priority', 'impact', 'urgency', 'category', 'assignment_group', 'closed_code', 'made_sla'],
    suitability:
      'Enterprise-grade ITIL schema for calibrating L1/L2/L3 escalation routing rules and SLA risk prioritization.',
    dualPurpose: 'Dual-Purpose: Incident Lifecycle Analysis + Escalation Routing Validation',
  },
  {
    id: 'ds-5',
    useCase: 'Incident Management',
    name: 'IT Incident Response & Resolution Log',
    source: 'Kaggle',
    url: 'https://www.kaggle.com/datasets/vipulshahi/incident-response-log',
    description:
      'Operational incident records mapping short descriptions, service categories, root cause notes, and verified remediation steps.',
    columns: ['incident_id', 'short_description', 'category', 'root_cause', 'resolution_notes', 'priority'],
    suitability:
      'Maps 1-to-1 with data/incidents.csv to populate the Phase 3 FAISS vector store and ground Phase 5/6 agents.',
    dualPurpose: 'Dual-Purpose: FAISS Knowledge Base (Phase 3) + RCA & Solution Grounding (Phases 5–6)',
  },
  {
    id: 'ds-6',
    useCase: 'Log Analysis',
    name: 'LogHub — Large-Scale Real-World System Log Collection',
    source: 'GitHub',
    url: 'https://github.com/logpai/loghub',
    description:
      '19 real-world system log collections (77GB+) spanning Linux, Apache, HDFS, Spark, OpenStack, Zookeeper, Windows, and BGL with INFO/WARN/ERROR/FATAL lines.',
    columns: ['Timestamp', 'Level', 'Component', 'PID', 'Content', 'EventId', 'EventTemplate'],
    suitability:
      'Gold-standard production log corpus to stress-test log_parser.py, severity ranking, and recurring error detection.',
  },
  {
    id: 'ds-7',
    useCase: 'Log Analysis',
    name: 'LogHub-2.0 Annotated Production Logs',
    source: 'GitHub',
    url: 'https://github.com/logpai/loghub-2.0',
    description:
      'Annotated extensions of Apache, Linux, OpenStack, and HDFS logs featuring ground-truth parsed templates and anomaly/failure markers.',
    columns: ['LineId', 'Date', 'Time', 'Level', 'Component', 'Content', 'EventId', 'EventTemplate'],
    suitability:
      'Provides verified event templates for benchmarking structured vs. unstructured log parsing accuracy.',
    dualPurpose: 'Dual-Purpose: Log Parsing Accuracy (Phase 4) + Anomaly-to-RCA Evaluation',
  },
  {
    id: 'ds-8',
    useCase: 'Root Cause Analysis',
    name: 'GAIA Microservice AIOps Fault Injection Dataset',
    source: 'GitHub',
    url: 'https://github.com/CloudWise-OpenSource/GAIA-DataSet',
    description:
      'Synchronized microservice logs, system metrics, and distributed traces paired with injected root cause labels (OOM, CPU exhaustion, network loss, DB stalls).',
    columns: ['timestamp', 'service_name', 'log_message', 'metric_value', 'fault_type', 'root_cause_service'],
    suitability:
      'Links raw ERROR/CRITICAL log lines directly to known ground-truth root causes for Phase 5 RCA evaluation.',
    dualPurpose: 'Dual-Purpose: Log Analysis (Phase 4) + Ground-Truth Root Cause Analysis (Phase 5)',
  },
  {
    id: 'ds-9',
    useCase: 'Root Cause Analysis',
    name: 'RCAEval Microservice Root Cause Benchmark',
    source: 'GitHub',
    url: 'https://github.com/phamquiluan/RCAEval',
    description:
      '735 annotated real failure cases across Online Boutique, Sock Shop, and Train Ticket with synchronized metrics, logs, traces, and root cause labels.',
    columns: ['case_id', 'fault_category', 'root_cause_indicator', 'logs.csv', 'metrics.csv', 'traces.csv'],
    suitability:
      'Enables rigorous scoring of RCA evidence attribution and confidence calibration across multi-service outages.',
    dualPurpose: 'Dual-Purpose: Multi-Modal RCA Benchmarking + Escalation Threshold Tuning',
  },
];

export const PHASE_2_MODEL_COMPARISON: ModelComparisonRow[] = [
  {
    model: 'XGBoost Classifier (GridSearchCV)',
    accuracy: 0.9333,
    precision: 0.9412,
    recall: 0.9333,
    f1Score: 0.9328,
    cvF1Mean: 0.9145,
    bestParams: 'n_estimators=200, max_depth=6, lr=0.1',
    isBest: true,
  },
  {
    model: 'Random Forest Classifier',
    accuracy: 0.9000,
    precision: 0.9085,
    recall: 0.9000,
    f1Score: 0.8984,
    cvF1Mean: 0.8891,
    bestParams: 'n_estimators=300, max_depth=None',
  },
  {
    model: 'LightGBM Classifier',
    accuracy: 0.8889,
    precision: 0.8950,
    recall: 0.8889,
    f1Score: 0.8862,
    cvF1Mean: 0.8740,
    bestParams: 'n_estimators=100, learning_rate=0.05',
  },
];

export const INITIAL_SEED_REPORTS: FinalReport[] = [
  {
    report_id: 'RPT-4F92A1C0',
    timestamp: '2026-12-01T08:14:22Z',
    ticket: 'Database queries running slow across reporting dashboards during peak hours',
    priority: 'High',
    submitter: 'Priya Nair',
    category: 'Database',
    classification_confidence: 0.94,
    log_summary: {
      total_errors: 2,
      total_warnings: 1,
      critical_issues: [],
      top_issue: 'Connection pool exhausted: database queries waiting for idle session',
      issue_summary:
        'Parsed 4 log line(s) affecting PostgreSQL / pgbouncer: primary finding is "Connection pool exhausted: database queries waiting for idle session" (ERROR) and "Query timeout exceeded 30000ms on reporting_summary" (ERROR). Verified as NON-CRITICAL (severity 38/100): localized recoverable fault(s) with no fatal crash or sustained outage.',
      affected_components: ['PostgreSQL / pgbouncer'],
      time_span: '2024-01-15 10:12:04 -> 2024-01-15 10:13:45',
      failure_clusters: [
        {
          pattern: 'Connection pool exhausted: database queries waiting for idle session',
          count: 1,
          level: 'ERROR',
          verified_critical: false,
          sample_message: 'Connection pool exhausted: database queries waiting for idle session',
        },
        {
          pattern: 'Query timeout exceeded <metric> on reporting_summary',
          count: 1,
          level: 'ERROR',
          verified_critical: false,
          sample_message: 'Query timeout exceeded 30000ms on reporting_summary',
        },
        {
          pattern: 'Connection pool utilization at <metric> on pgbouncer',
          count: 1,
          level: 'WARNING',
          verified_critical: false,
          sample_message: 'Connection pool utilization at 94% on pgbouncer',
        },
      ],
      criticality: {
        verdict: 'Non-Critical',
        is_critical: false,
        severity_score: 38,
        rationale:
          'Non-critical fault verified (38/100): 2 error(s) and 1 warning(s) without fatal crash signatures or an unrecovered error storm.',
        verified_critical_signals: [],
        non_critical_issues: [
          'Connection pool exhausted: database queries waiting for idle session',
          'Query timeout exceeded 30000ms on reporting_summary',
          'Connection pool utilization at 94% on pgbouncer',
        ],
        false_positive_filtered: [],
        ticket_log_corroboration: 0.78,
        checks: [
          {
            check: 'Severe / Host-Fatal Signature Verification',
            status: 'clear',
            detail:
              'No host-fatal signatures (OOM killer, kernel panic, data corruption, disk full, expired TLS) detected.',
          },
          {
            check: 'Sustained Error Storm & Recurrence Gate',
            status: 'clear',
            detail: '2 localized error(s) below critical storm threshold (max cluster count: 1).',
          },
          {
            check: 'False-Positive & Benign Health Signal Guard',
            status: 'clear',
            detail: 'No negated zero-error lines or soft deprecation notices required filtering.',
          },
          {
            check: 'Ticket-to-Log Corroboration',
            status: 'clear',
            detail: 'Active log faults align with ticket symptoms (78% lexical overlap).',
          },
        ],
      },
      errors: [
        'Connection pool exhausted: database queries waiting for idle session',
        'Query timeout exceeded 30000ms on reporting_summary',
      ],
      warnings: ['Connection pool utilization at 94% on pgbouncer'],
      recurring_errors: [],
    },
    similar_incidents_found: 5,
    similar_incidents: [
      {
        incident_id: 'I1002',
        incident_description: 'Database queries running slow across reporting dashboards',
        root_cause: 'Connection pool exhausted due to unclosed idle client sessions',
        resolution: 'Increase max DB connections in pgbouncer and terminate stale idle-in-transaction sessions',
        category: 'Database',
        similarity_score: 0.94,
      },
      {
        incident_id: 'I1018',
        incident_description: 'MySQL read replica lagging behind primary by over 5 minutes',
        root_cause: 'Large unindexed bulk update running single-threaded SQL apply thread',
        resolution: 'Enable multi-threaded slave replication and batch bulk updates into smaller chunks',
        category: 'Database',
        similarity_score: 0.61,
      },
    ],
    root_cause: 'Connection pool exhausted due to unclosed idle client sessions on pgbouncer during reporting batch spikes',
    rca_confidence: 0.89,
    rca_confidence_label: 'High',
    rca_reasoning:
      'Strong semantic match (0.94) to historical incident I1002 corroborated directly by pgbouncer 94% saturation warning and connection pool exhaustion error logs.',
    evidence: [
      'Log error: Connection pool exhausted: database queries waiting for idle session',
      'Log error: Query timeout exceeded 30000ms on reporting_summary',
      'Similar incident: Connection pool exhausted due to unclosed idle client sessions (similarity: 0.94)',
    ],
    solution:
      'Increase max DB connections in pgbouncer, terminate stale idle-in-transaction sessions, and validate query latency returns under 500ms.',
    solution_source: 'Historical incident match + LLM reasoning',
    steps: [
      'Step 1: Connect to the pgbouncer admin console and inspect active vs idle_in_transaction sessions',
      'Step 2: Terminate stale idle-in-transaction sessions exceeding 5 minutes using pg_terminate_backend',
      'Step 3: Increase default_pool_size and max_client_conn in pgbouncer.ini and reload service',
      'Step 4: Run synthetic reporting dashboard query and verify latency returns below SLA threshold',
    ],
    preventive_measures: [
      'Enforce idle_in_transaction_session_timeout = 60000ms at the PostgreSQL role level',
      'Configure Prometheus alert when pgbouncer pool utilization exceeds 80% for 3 minutes',
      'Route heavy analytical reporting queries to a dedicated read replica',
    ],
    status: 'Resolved',
    escalation_required: false,
    escalation_details: null,
    execution_time_seconds: 1.42,
    engine_used: 'local',
    node_traces: [
      { node: 'classify_ticket', label: 'ML Classifier', duration_ms: 48, status: 'completed', detail: 'Database (94%)' },
      { node: 'retrieve_incidents', label: 'FAISS RAG', duration_ms: 92, status: 'completed', detail: '5 matches (top 0.94)' },
      { node: 'analyze_logs', label: 'Log Agent', duration_ms: 34, status: 'completed', detail: '2 errors, 1 warning' },
      { node: 'generate_rca', label: 'RCA Agent', duration_ms: 610, status: 'completed', detail: 'Confidence 0.89 (High)' },
      { node: 'solution_agent', label: 'Solution Agent', duration_ms: 520, status: 'completed', detail: '4 steps generated' },
      { node: 'generate_final_report', label: 'Report Builder', duration_ms: 18, status: 'completed', detail: 'Status: Resolved' },
    ],
  },
  {
    report_id: 'RPT-8B31E7D4',
    timestamp: '2026-12-01T07:45:10Z',
    ticket: 'VPN not connecting after system update with repeated handshake timeouts',
    priority: 'Critical',
    submitter: 'Marcus Vance',
    category: 'Network',
    classification_confidence: 0.91,
    log_summary: {
      total_errors: 2,
      total_warnings: 1,
      critical_issues: ['System out of memory: OOM killer activated'],
      top_issue: 'System out of memory: OOM killer activated',
      issue_summary:
        'Parsed 5 log line(s) affecting VPN Gateway, Linux Kernel / Memory: primary finding is "System out of memory: OOM killer activated" (CRITICAL) and "Connection timeout: unable to reach VPN server" (ERROR). Verified as CRITICAL (severity 100/100) due to confirmed host/service-fatal fault signature.',
      affected_components: ['VPN Gateway', 'Linux Kernel / Memory'],
      time_span: '2024-01-15 09:23:11 -> 2024-01-15 09:28:10',
      failure_clusters: [
        {
          pattern: 'System out of memory: OOM killer activated',
          count: 1,
          level: 'CRITICAL',
          verified_critical: true,
          sample_message: 'System out of memory: OOM killer activated',
        },
        {
          pattern: 'Connection timeout: unable to reach VPN server',
          count: 1,
          level: 'ERROR',
          verified_critical: false,
          sample_message: 'Connection timeout: unable to reach VPN server',
        },
        {
          pattern: 'VPN handshake failed: authentication error',
          count: 1,
          level: 'ERROR',
          verified_critical: false,
          sample_message: 'VPN handshake failed: authentication error',
        },
      ],
      criticality: {
        verdict: 'Critical',
        is_critical: true,
        severity_score: 100,
        rationale:
          'Criticality verified (100/100): System out of memory: OOM killer activated',
        verified_critical_signals: ['System out of memory: OOM killer activated'],
        non_critical_issues: [
          'Connection timeout: unable to reach VPN server',
          'VPN handshake failed: authentication error',
          'High memory usage detected: 87%',
        ],
        false_positive_filtered: [],
        ticket_log_corroboration: 0.82,
        checks: [
          {
            check: 'Severe / Host-Fatal Signature Verification',
            status: 'triggered',
            detail:
              'Confirmed fatal signature: Out-of-memory / OOM killer termination: "System out of memory: OOM killer activated"',
          },
          {
            check: 'Sustained Error Storm & Recurrence Gate',
            status: 'clear',
            detail: '2 localized error(s) below critical storm threshold (max cluster count: 1).',
          },
          {
            check: 'False-Positive & Benign Health Signal Guard',
            status: 'clear',
            detail: 'No negated zero-error lines or soft deprecation notices required filtering.',
          },
          {
            check: 'Ticket-to-Log Corroboration',
            status: 'clear',
            detail: 'Active log faults align with ticket symptoms (82% lexical overlap).',
          },
        ],
      },
      errors: [
        'Connection timeout: unable to reach VPN server',
        'VPN handshake failed: authentication error',
      ],
      warnings: ['High memory usage detected: 87%'],
      recurring_errors: [],
    },
    similar_incidents_found: 5,
    similar_incidents: [
      {
        incident_id: 'I1001',
        incident_description: 'VPN timeout after office hours and system updates',
        root_cause: 'VPN authentication service down due to crashed auth daemon',
        resolution: 'Restart VPN auth service using systemctl restart vpn-auth and verify daemon health',
        category: 'Network',
        similarity_score: 0.91,
      },
      {
        incident_id: 'I1023',
        incident_description: 'VPN handshake failed with authentication error after patch',
        root_cause: 'Updated OpenSSL cipher suite incompatible with legacy VPN client',
        resolution: 'Enable TLS 1.2/1.3 compatible cipher suite on VPN gateway and push client update',
        category: 'Network',
        similarity_score: 0.83,
      },
    ],
    root_cause: 'VPN authentication daemon crashed following update alongside host-level OOM killer termination',
    rca_confidence: 0.84,
    rca_confidence_label: 'High',
    rca_reasoning:
      'Handshake failure and VPN server timeout match historical incident I1001, while a concurrent CRITICAL OOM killer event mandates L3 human intervention before automated restart.',
    evidence: [
      'Critical log issue: System out of memory: OOM killer activated',
      'Log error: Connection timeout: unable to reach VPN server',
      'Log error: VPN handshake failed: authentication error',
      'Similar incident: VPN authentication service down due to crashed auth daemon (similarity: 0.91)',
    ],
    solution: '',
    steps: [],
    preventive_measures: [],
    status: 'Escalated',
    escalation_required: true,
    escalation_details: {
      status: 'Escalated',
      escalation_required: true,
      escalation_reason:
        'Detected 1 CRITICAL log issue(s) requiring mandatory human intervention (System out of memory: OOM killer activated).',
      escalation_level: 'L3',
      escalation_summary:
        'VPN connectivity failed post-update with handshake errors and a host CRITICAL OOM killer event. Automated service restart is blocked by critical host instability. Senior Engineering should inspect memory dumps and VPN auth daemon stability first.',
      assigned_team: 'Senior Engineering + Management',
      priority: 'Critical',
      artifacts: {
        ticket: 'VPN not connecting after system update with repeated handshake timeouts',
        category: 'Network',
        root_cause: 'VPN authentication daemon crashed following update alongside host-level OOM killer termination',
        confidence: 0.84,
        confidence_label: 'High',
        log_errors: [
          'Connection timeout: unable to reach VPN server',
          'VPN handshake failed: authentication error',
        ],
        evidence: [
          'Critical log issue: System out of memory: OOM killer activated',
          'Log error: Connection timeout: unable to reach VPN server',
          'Log error: VPN handshake failed: authentication error',
        ],
        attempted_solution: '',
        similar_incidents_found: 5,
        top_similarity_score: 0.91,
      },
      recommended_actions: [
        'Assign to L3 Senior Engineering + Management immediately',
        'Share full log dump with assigned engineer',
        'Check for recent network infrastructure changes',
        'Treat as P1 incident and initiate war room',
      ],
      timestamp: '2026-12-01T07:45:10Z',
    },
    execution_time_seconds: 1.18,
    engine_used: 'local',
    node_traces: [
      { node: 'classify_ticket', label: 'ML Classifier', duration_ms: 42, status: 'completed', detail: 'Network (91%)' },
      { node: 'retrieve_incidents', label: 'FAISS RAG', duration_ms: 88, status: 'completed', detail: '5 matches (top 0.91)' },
      { node: 'analyze_logs', label: 'Log Agent', duration_ms: 29, status: 'completed', detail: '1 CRITICAL, 2 errors' },
      { node: 'generate_rca', label: 'RCA Agent', duration_ms: 540, status: 'completed', detail: 'Confidence 0.84 (High)' },
      { node: 'escalation_agent', label: 'Escalation Agent', duration_ms: 460, status: 'completed', detail: 'L3 · Critical' },
      { node: 'generate_final_report', label: 'Report Builder', duration_ms: 21, status: 'completed', detail: 'Status: Escalated' },
    ],
  },
];
