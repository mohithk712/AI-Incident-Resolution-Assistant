export type IncidentStatus = 'Resolved' | 'Escalated' | 'Failed';
export type ConfidenceLabel = 'High' | 'Medium' | 'Low';
export type TicketPriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type EscalationLevel = 'L1' | 'L2' | 'L3';
export type AnalysisEngine = 'gemini' | 'local';

export interface TicketDraft {
  description: string;
  category: string;
  priority: TicketPriority;
  submitter: string;
}

export interface ParsedLogEntry {
  timestamp: string;
  log_level: 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
  message: string;
}

export interface RankedIssue {
  rank: number;
  level: 'CRITICAL' | 'ERROR' | 'WARNING';
  message: string;
}

export type CriticalityVerdict = 'Critical' | 'Non-Critical' | 'No Active Fault (Nominal)';

export interface CriticalityCheck {
  check: string;
  status: 'triggered' | 'clear' | 'filtered';
  detail: string;
}

export interface CriticalityAssessment {
  verdict: CriticalityVerdict;
  is_critical: boolean;
  severity_score: number;
  rationale: string;
  verified_critical_signals: string[];
  non_critical_issues: string[];
  false_positive_filtered: string[];
  ticket_log_corroboration: number;
  checks: CriticalityCheck[];
}

export interface FailureCluster {
  pattern: string;
  count: number;
  level: 'CRITICAL' | 'ERROR' | 'WARNING';
  verified_critical: boolean;
  sample_message: string;
}

export interface LogAnalysis {
  total_entries: number;
  summary: {
    INFO: number;
    WARNING: number;
    ERROR: number;
    CRITICAL: number;
  };
  errors: string[];
  warnings: string[];
  critical_issues: string[];
  recurring_errors: string[];
  ranked_issues: RankedIssue[];
  top_issue: string;
  issue_summary: string;
  affected_components: string[];
  time_span: string;
  failure_clusters: FailureCluster[];
  criticality: CriticalityAssessment;
}

export interface SimilarIncident {
  incident_id: string;
  incident_description: string;
  root_cause: string;
  resolution: string;
  category: string;
  similarity_score: number;
}

export interface EscalationArtifacts {
  ticket: string;
  category: string;
  root_cause: string;
  confidence: number;
  confidence_label: ConfidenceLabel;
  log_errors: string[];
  evidence: string[];
  attempted_solution: string;
  similar_incidents_found: number;
  top_similarity_score: number;
}

export interface EscalationOutput {
  status: 'Escalated' | 'Resolved';
  escalation_required: boolean;
  escalation_reason: string;
  escalation_level: EscalationLevel;
  escalation_summary: string;
  assigned_team: string;
  priority: 'Critical' | 'High' | 'Medium';
  artifacts: EscalationArtifacts;
  recommended_actions: string[];
  timestamp: string;
}

export interface NodeExecutionTrace {
  node: string;
  label: string;
  model?: string;
  duration_ms: number;
  status: 'completed' | 'skipped' | 'failed';
  detail: string;
}

export interface FinalReport {
  report_id: string;
  timestamp: string;
  ticket: string;
  priority: TicketPriority;
  submitter: string;
  category: string;
  classification_confidence: number;
  log_summary: {
    total_errors: number;
    total_warnings: number;
    critical_issues: string[];
    top_issue: string;
    issue_summary?: string;
    affected_components?: string[];
    time_span?: string;
    failure_clusters?: FailureCluster[];
    criticality?: CriticalityAssessment;
    errors: string[];
    warnings: string[];
    recurring_errors: string[];
  };
  similar_incidents_found: number;
  similar_incidents: SimilarIncident[];
  root_cause: string;
  rca_confidence: number;
  rca_confidence_label: ConfidenceLabel;
  rca_reasoning: string;
  evidence: string[];
  solution: string;
  solution_source?: string;
  steps: string[];
  preventive_measures: string[];
  status: IncidentStatus;
  escalation_required: boolean;
  escalation_details: EscalationOutput | null;
  execution_time_seconds: number;
  engine_used: AnalysisEngine;
  node_traces: NodeExecutionTrace[];
  error?: string;
}

export interface DatasetEntry {
  id: string;
  useCase: 'IT Support Tickets' | 'Incident Management' | 'Log Analysis' | 'Root Cause Analysis';
  name: string;
  source: 'Kaggle' | 'GitHub' | 'UCI ML Repository' | 'Hugging Face';
  url: string;
  description: string;
  columns: string[];
  suitability: string;
  dualPurpose?: string;
}

export interface ModelComparisonRow {
  model: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  cvF1Mean: number;
  bestParams: string;
  isBest?: boolean;
}

export interface RepoFileEntry {
  path: string;
  directory: string;
  phase: string;
  sizeBytes: number;
  extension: string;
}
