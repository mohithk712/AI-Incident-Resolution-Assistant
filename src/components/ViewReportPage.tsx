import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileDown,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import type { FinalReport } from '../types/incident';
import { downloadIncidentReportPdf } from '../utils/pdfReport';

interface ViewReportPageProps {
  report: FinalReport | null;
  onNavigate: (tab: string) => void;
}

export function ViewReportPage({ report, onNavigate }: ViewReportPageProps) {
  const [showErrors, setShowErrors] = useState(false);
  const [showChecks, setShowChecks] = useState(true);
  const [showArtifactsJson, setShowArtifactsJson] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [pdfDownloaded, setPdfDownloaded] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  if (!report) {
    return (
      <div className="max-w-2xl bg-[#111827] border border-[#1F2A40] rounded-lg p-8 space-y-4">
        <h2 className="text-base font-semibold text-slate-100">No Incident Report Loaded</h2>
        <p className="text-sm text-slate-400">
          Submit an incident ticket and run the analysis workflow to generate a verified report.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('submit')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white text-sm font-medium transition-[background-color,transform] duration-150"
        >
          Go to Submit Ticket
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${report.report_id}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadPdf = () => {
    try {
      setPdfError(null);
      downloadIncidentReportPdf(report);
      setPdfDownloaded(true);
      window.setTimeout(() => setPdfDownloaded(false), 2400);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Failed to generate PDF report.');
    }
  };

  const handleCopyReportId = async () => {
    try {
      await navigator.clipboard.writeText(report.report_id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      setCopiedId(false);
    }
  };

  const confidencePercent = Math.round(report.rca_confidence * 100);
  const statusColor =
    report.status === 'Resolved'
      ? 'text-emerald-400'
      : report.status === 'Escalated'
        ? 'text-red-400'
        : 'text-amber-400';

  const criticality = report.log_summary.criticality;
  const verdict =
    criticality?.verdict ??
    (report.log_summary.critical_issues.length > 0
      ? 'Critical'
      : report.log_summary.total_errors > 0 || report.log_summary.total_warnings > 0
        ? 'Non-Critical'
        : 'No Active Fault (Nominal)');
  const severityScore =
    criticality?.severity_score ??
    (report.log_summary.critical_issues.length > 0
      ? 90
      : report.log_summary.total_errors > 0
        ? 36
        : 0);

  const verdictColor =
    verdict === 'Critical'
      ? 'text-red-400'
      : verdict === 'Non-Critical'
        ? 'text-amber-400'
        : 'text-emerald-400';

  const summaryBoxTone =
    verdict === 'Critical'
      ? 'bg-[#2A1215]/80 border-red-500/45 text-red-100'
      : verdict === 'Non-Critical'
        ? 'bg-[#1D1B12]/80 border-amber-500/35 text-slate-100'
        : 'bg-[#0D261C]/70 border-emerald-500/35 text-emerald-100';

  const issueSummaryText =
    report.log_summary.issue_summary ??
    `Top parsed log finding: ${report.log_summary.top_issue}`;

  return (
    <div key={report.report_id} className="max-w-5xl space-y-6">
      {/* Section 1: Report Header */}
      <section className="bg-[#111827] border border-[#1F2A40] rounded-lg p-6 flex flex-wrap items-center justify-between gap-4 animate-section-enter">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-mono text-slate-100 font-medium">{report.report_id}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{report.timestamp}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{report.execution_time_seconds.toFixed(2)}s</span>
            <span aria-hidden="true">·</span>
            <span>{report.engine_used === 'gemini' ? 'Cloud AI' : 'Local ML / KB'}</span>
          </div>
          <h2 className="mt-2 text-xl font-semibold text-slate-100">Incident Analysis Report</h2>
        </div>

        <div className="flex flex-wrap items-center gap-5">
          <div className="text-right">
            <p className="text-xs text-slate-400">Log Criticality</p>
            <p className={`text-sm font-semibold ${verdictColor}`}>
              {verdict} ({severityScore}/100)
            </p>
          </div>
          <div className="h-8 w-px bg-[#1F2A40] hidden sm:block" aria-hidden="true" />
          <div className={`inline-flex items-center gap-2 text-sm font-semibold ${statusColor}`}>
            {report.status === 'Resolved' ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <ShieldAlert className="w-5 h-5" />
            )}
            <span>{report.status}</span>
          </div>
        </div>
      </section>

      {/* Section 2: Ticket Summary */}
      <section
        style={{ animationDelay: '35ms' }}
        className="bg-[#111827] border border-[#1F2A40] rounded-lg p-6 space-y-4 animate-section-enter"
      >
        <h3 className="text-sm font-semibold text-slate-200">01. Ticket Summary</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2">
            <p className="text-xs text-slate-400 mb-1">Ticket Description</p>
            <p className="text-sm text-slate-100 leading-relaxed">{report.ticket}</p>
          </div>
          <div className="space-y-3 text-sm border-t md:border-t-0 md:border-l border-[#1F2A40] pt-4 md:pt-0 md:pl-6">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Predicted Category</span>
              <span className="font-medium text-slate-100">{report.category}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Classifier Confidence</span>
              <span className="font-mono tabular-nums text-blue-400">
                {Math.round(report.classification_confidence * 100)}%
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Priority</span>
              <span className="font-medium text-slate-200">{report.priority}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Submitter</span>
              <span className="text-slate-300">{report.submitter}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Log Analysis & Criticality Verification */}
      <section
        style={{ animationDelay: '70ms' }}
        className="bg-[#111827] border border-[#1F2A40] rounded-lg p-6 space-y-5 animate-section-enter"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-200">
            02. Log Summary &amp; Criticality Verification
          </h3>
          <span className={`text-xs font-semibold ${verdictColor}`}>
            Verdict: {verdict} · Severity {severityScore}/100
          </span>
        </div>

        {/* Log-Derived Executive Summary */}
        <div className={`rounded-md p-4 border space-y-2 ${summaryBoxTone}`}>
          <div className="flex items-start gap-3">
            {verdict === 'Critical' ? (
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
            ) : verdict === 'Non-Critical' ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            ) : (
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
            )}
            <div className="space-y-1.5 text-sm">
              <p className="font-medium leading-relaxed">{issueSummaryText}</p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300/80">
                {report.log_summary.affected_components &&
                  report.log_summary.affected_components.length > 0 && (
                    <span>
                      Components: {report.log_summary.affected_components.join(', ')}
                    </span>
                  )}
                {report.log_summary.time_span && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{report.log_summary.time_span}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Metric Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-[#090D16] border border-[#1F2A40] rounded-md p-4">
            <p className="text-xs text-slate-400">Active Errors</p>
            <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-amber-400">
              {report.log_summary.total_errors}
            </p>
          </div>
          <div className="bg-[#090D16] border border-[#1F2A40] rounded-md p-4">
            <p className="text-xs text-slate-400">Active Warnings</p>
            <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-200">
              {report.log_summary.total_warnings}
            </p>
          </div>
          <div className="bg-[#090D16] border border-[#1F2A40] rounded-md p-4">
            <p className="text-xs text-slate-400">Verified Critical</p>
            <p
              className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${
                report.log_summary.critical_issues.length > 0 ? 'text-red-400' : 'text-slate-200'
              }`}
            >
              {report.log_summary.critical_issues.length}
            </p>
          </div>
          <div className="bg-[#090D16] border border-[#1F2A40] rounded-md p-4">
            <p className="text-xs text-slate-400">Filtered Noise</p>
            <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-emerald-400">
              {criticality?.false_positive_filtered.length ?? 0}
            </p>
          </div>
        </div>

        {/* Failure Clusters Grouped From Logs */}
        {report.log_summary.failure_clusters && report.log_summary.failure_clusters.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-400">Grouped Failure Clusters From Logs</p>
            <ul className="divide-y divide-[#1F2A40] bg-[#090D16] border border-[#1F2A40] rounded-md">
              {report.log_summary.failure_clusters.slice(0, 5).map((cluster, idx) => (
                <li
                  key={`${cluster.pattern}-${idx}`}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`font-mono font-medium shrink-0 ${
                        cluster.level === 'CRITICAL'
                          ? 'text-red-400'
                          : cluster.level === 'ERROR'
                            ? 'text-amber-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {cluster.level}
                    </span>
                    <span className="font-mono text-slate-200 truncate">{cluster.sample_message}</span>
                  </div>
                  <span className="font-mono tabular-nums text-slate-400 shrink-0">
                    {cluster.count}x · {cluster.verified_critical ? 'Critical' : 'Non-Critical'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Criticality Verification Checks */}
        {criticality && criticality.checks.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowChecks((v) => !v)}
              aria-expanded={showChecks}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
            >
              {showChecks ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              {showChecks ? 'Hide' : 'Show'} criticality verification checks ({criticality.checks.length})
            </button>
            {showChecks && (
              <ul className="mt-3 divide-y divide-[#1F2A40] bg-[#090D16] border border-[#1F2A40] rounded-md animate-reveal">
                {criticality.checks.map((chk) => (
                  <li key={chk.check} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-slate-200">{chk.check}</p>
                      <p className="text-slate-400 mt-0.5 leading-relaxed">{chk.detail}</p>
                    </div>
                    <span
                      className={`font-medium shrink-0 ${
                        chk.status === 'triggered'
                          ? 'text-red-400'
                          : chk.status === 'filtered'
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {chk.status === 'triggered'
                        ? 'Triggered'
                        : chk.status === 'filtered'
                          ? 'Filtered'
                          : 'Clear'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Filtered False Positives */}
        {criticality && criticality.false_positive_filtered.length > 0 && (
          <div className="bg-[#0D261C]/50 border border-emerald-500/30 rounded-md p-4 space-y-1.5">
            <p className="text-xs font-semibold text-emerald-300">
              False-Positive &amp; Self-Recovered Signals Excluded
            </p>
            <ul className="space-y-1 text-xs text-slate-300">
              {criticality.false_positive_filtered.map((item, idx) => (
                <li key={`${item}-${idx}`}>• {item}</li>
              ))}
            </ul>
          </div>
        )}

        {report.log_summary.errors.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowErrors((v) => !v)}
              aria-expanded={showErrors}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
            >
              {showErrors ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              {showErrors ? 'Hide' : 'Show'} full extracted error list ({report.log_summary.errors.length})
            </button>
            {showErrors && (
              <ul className="mt-3 space-y-1.5 font-mono text-xs text-slate-300 bg-[#090D16] border border-[#1F2A40] rounded-md p-4 animate-reveal">
                {report.log_summary.errors.map((err, i) => (
                  <li key={`${err}-${i}`}>• {err}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Section 4: Similar Incidents Found */}
      <section
        style={{ animationDelay: '105ms' }}
        className="bg-[#111827] border border-[#1F2A40] rounded-lg overflow-hidden animate-section-enter"
      >
        <div className="px-6 py-4 border-b border-[#1F2A40] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-200">
            03. Similar Historical Incidents ({report.similar_incidents_found})
          </h3>
          <span className="text-xs text-slate-400">Semantic KB Retrieval</span>
        </div>

        {report.similar_incidents.length === 0 ? (
          <p className="p-6 text-sm text-slate-300">
            {verdict === 'No Active Fault (Nominal)'
              ? 'Historical outage retrieval was skipped because the submitted logs verified nominal with no active faults.'
              : 'No similar historical incidents matched the submitted ticket and log signatures above threshold.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#1F2A40] text-xs text-slate-400">
                  <th className="py-3 px-6">Incident Description</th>
                  <th className="py-3 px-4">Root Cause</th>
                  <th className="py-3 px-4">Verified Resolution</th>
                  <th className="py-3 px-6 text-right">Similarity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2A40]">
                {report.similar_incidents.map((inc) => {
                  const scoreColor =
                    inc.similarity_score >= 0.85
                      ? 'text-emerald-400'
                      : inc.similarity_score >= 0.6
                        ? 'text-amber-400'
                        : 'text-red-400';
                  return (
                    <tr key={inc.incident_id} className="hover:bg-[#172033]/50 transition-colors duration-150">
                      <td className="py-3 px-6 text-slate-200 max-w-xs">{inc.incident_description}</td>
                      <td className="py-3 px-4 text-slate-300 max-w-xs">{inc.root_cause}</td>
                      <td className="py-3 px-4 text-slate-400 max-w-xs">{inc.resolution}</td>
                      <td className={`py-3 px-6 text-right font-mono tabular-nums font-semibold ${scoreColor}`}>
                        {inc.similarity_score.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Section 5: Root Cause Analysis */}
      <section
        style={{ animationDelay: '140ms' }}
        className="bg-[#111827] border border-[#1F2A40] rounded-lg p-6 space-y-5 animate-section-enter"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-200">04. Root Cause Analysis</h3>
          <span
            className={`text-xs font-mono font-medium ${
              report.rca_confidence_label === 'High'
                ? 'text-emerald-400'
                : report.rca_confidence_label === 'Medium'
                  ? 'text-amber-400'
                  : 'text-red-400'
            }`}
          >
            Confidence: {confidencePercent}% ({report.rca_confidence_label})
          </span>
        </div>

        <div className="bg-[#0E1A2F] border border-blue-500/30 rounded-md p-4">
          <p className="text-xs text-blue-300 font-medium mb-1">Identified Root Cause</p>
          <p className="text-sm text-slate-100 leading-relaxed">{report.root_cause}</p>
        </div>

        <div>
          <div className="w-full h-2.5 rounded-full bg-[#1E293B] overflow-hidden">
            <div
              style={{ width: `${confidencePercent}%` }}
              className={`h-full animate-bar-fill ${
                report.rca_confidence >= 0.8
                  ? 'bg-emerald-500'
                  : report.rca_confidence >= 0.6
                    ? 'bg-amber-500'
                    : 'bg-red-500'
              }`}
            />
          </div>
          <p className="mt-2 text-xs text-slate-400 leading-relaxed">{report.rca_reasoning}</p>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-400 mb-2">Supporting Evidence</p>
          <ul className="space-y-1.5 text-sm text-slate-300">
            {report.evidence.map((ev, idx) => (
              <li key={`${ev}-${idx}`} className="flex items-start gap-2">
                <span className="text-blue-400 font-mono text-xs mt-1">•</span>
                <span>{ev}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Section 6: Automated Resolution (when Resolved) */}
      {report.status === 'Resolved' && (
        <section
          style={{ animationDelay: '175ms' }}
          className="bg-[#111827] border border-[#1F2A40] rounded-lg p-6 space-y-5 animate-section-enter"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-emerald-300">
              {verdict === 'No Active Fault (Nominal)'
                ? '05. Non-Critical / Closure Guidance'
                : '05. Automated Resolution Plan'}
            </h3>
            {report.solution_source && (
              <span className="text-xs text-slate-400">{report.solution_source}</span>
            )}
          </div>

          <div className="bg-[#0D261C]/80 border border-emerald-500/30 rounded-md p-4 text-sm text-emerald-100 leading-relaxed">
            {report.solution}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <p className="text-xs font-medium text-slate-400 mb-2.5">Actionable Steps</p>
              <ol className="space-y-2 text-sm text-slate-200">
                {report.steps.map((step, idx) => (
                  <li key={`${step}-${idx}`} className="bg-[#090D16] border border-[#1F2A40] rounded-md px-3.5 py-2.5">
                    {step}
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400 mb-2.5">Preventive Measures</p>
              <ul className="space-y-2 text-sm text-slate-300">
                {report.preventive_measures.map((pm, idx) => (
                  <li key={`${pm}-${idx}`} className="bg-[#090D16] border border-[#1F2A40] rounded-md px-3.5 py-2.5">
                    • {pm}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Section 7: Escalation Details (when Escalated) */}
      {report.status === 'Escalated' && report.escalation_details && (
        <section
          style={{ animationDelay: '175ms' }}
          className="bg-[#111827] border border-red-500/40 rounded-lg p-6 space-y-5 animate-section-enter"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-red-300">05. Human Escalation Handoff</h3>
            <span className="text-xs text-red-300">
              Level: {report.escalation_details.escalation_level} · Team: {report.escalation_details.assigned_team} · Priority: {report.escalation_details.priority}
            </span>
          </div>

          <div className="bg-[#2A1215]/70 border border-red-500/30 rounded-md p-4 space-y-2 text-sm">
            <p className="font-medium text-red-200">{report.escalation_details.escalation_reason}</p>
            <p className="text-slate-200 leading-relaxed">{report.escalation_details.escalation_summary}</p>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-400 mb-2">Recommended Immediate Actions</p>
            <ol className="space-y-2 text-sm text-slate-200">
              {report.escalation_details.recommended_actions.map((action, idx) => (
                <li key={`${action}-${idx}`} className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-red-400 mt-0.5">0{idx + 1}.</span>
                  <span>{action}</span>
                </li>
              ))}
            </ol>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowArtifactsJson((v) => !v)}
              aria-expanded={showArtifactsJson}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
            >
              {showArtifactsJson ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              {showArtifactsJson ? 'Hide' : 'Inspect'} Full Escalation Artifacts JSON
            </button>
            {showArtifactsJson && (
              <pre className="mt-3 p-4 rounded-md bg-[#090D16] border border-[#1F2A40] font-mono text-xs text-slate-300 overflow-x-auto animate-reveal">
                {JSON.stringify(report.escalation_details.artifacts, null, 2)}
              </pre>
            )}
          </div>
        </section>
      )}

      {/* Section 8: Export Actions */}
      <section
        style={{ animationDelay: '210ms' }}
        className="no-print bg-[#111827] border border-[#1F2A40] rounded-lg p-5 flex flex-wrap items-center justify-between gap-4 animate-section-enter"
      >
        <div className="text-xs text-slate-400">
          Export full structured JSON payload or download a formatted PDF incident report directly.
          {pdfError && (
            <p className="mt-1.5 text-xs text-red-400" role="alert">
              {pdfError}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white text-xs font-medium transition-[background-color,transform] duration-150 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download JSON Report
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#172033] hover:bg-[#1E2B44] active:scale-[0.98] border border-[#24314A] text-slate-200 text-xs font-medium transition-[background-color,transform] duration-150 whitespace-nowrap"
          >
            {pdfDownloaded ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            {pdfDownloaded ? 'PDF Downloaded' : 'Download PDF Report'}
          </button>
          <button
            type="button"
            onClick={handleCopyReportId}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#172033] hover:bg-[#1E2B44] active:scale-[0.98] border border-[#24314A] text-slate-200 text-xs font-medium transition-[background-color,transform] duration-150 whitespace-nowrap"
          >
            {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedId ? 'Copied ID' : 'Copy Report ID'}
          </button>
        </div>
      </section>
    </div>
  );
}
