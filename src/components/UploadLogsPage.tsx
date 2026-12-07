import { AlertTriangle, ArrowRight, CheckCircle2, FileText, ShieldAlert, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useMemo, type ChangeEvent } from 'react';
import { SAMPLE_LOG_PRESETS } from '../data/knowledgeBase';
import { analyzeLogs } from '../utils/incidentEngine';

interface UploadLogsPageProps {
  currentLogs: string;
  onUpdateLogs: (logs: string) => void;
  onProceedToAnalysis: () => void;
}

export function UploadLogsPage({
  currentLogs,
  onUpdateLogs,
  onProceedToAnalysis,
}: UploadLogsPageProps) {
  const analysis = useMemo(() => analyzeLogs(currentLogs), [currentLogs]);
  const lines = useMemo(
    () => (currentLogs.trim() ? currentLogs.split(/\r?\n/) : []),
    [currentLogs]
  );

  const handleFileUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateLogs(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const verdict = analysis.criticality.verdict;
  const verdictTone =
    verdict === 'Critical'
      ? {
          container: 'bg-[#2A1215]/90 border-red-500/45',
          title: 'text-red-300',
          body: 'text-red-100/90',
          score: 'text-red-400',
          Icon: ShieldAlert,
        }
      : verdict === 'Non-Critical'
        ? {
            container: 'bg-[#1D1B12]/90 border-amber-500/40',
            title: 'text-amber-300',
            body: 'text-slate-200',
            score: 'text-amber-400',
            Icon: AlertTriangle,
          }
        : {
            container: 'bg-[#0D261C]/80 border-emerald-500/35',
            title: 'text-emerald-300',
            body: 'text-emerald-100/90',
            score: 'text-emerald-400',
            Icon: ShieldCheck,
          };

  const VerdictIcon = verdictTone.Icon;

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Upload System Logs</h2>
          <p className="mt-1 text-sm text-slate-400">
            Upload a .txt/.log file or paste raw logs for real-time summarization, false-positive filtering, and criticality verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdateLogs(SAMPLE_LOG_PRESETS.critical)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#172033] hover:bg-[#1E2B44] active:scale-[0.98] border border-[#24314A] text-slate-200 text-xs font-medium transition-[background-color,transform] duration-150 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-red-400" />
            Critical Sample
          </button>
          <button
            type="button"
            onClick={() => onUpdateLogs(SAMPLE_LOG_PRESETS.nonCritical)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#172033] hover:bg-[#1E2B44] active:scale-[0.98] border border-[#24314A] text-slate-200 text-xs font-medium transition-[background-color,transform] duration-150 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-amber-400" />
            Non-Critical Sample
          </button>
          <button
            type="button"
            onClick={() => onUpdateLogs(SAMPLE_LOG_PRESETS.nominal)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#172033] hover:bg-[#1E2B44] active:scale-[0.98] border border-[#24314A] text-slate-200 text-xs font-medium transition-[background-color,transform] duration-150 whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            Nominal / False-Positive
          </button>
          {currentLogs.trim() && (
            <button
              type="button"
              onClick={() => onUpdateLogs('')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#172033] hover:bg-[#2A1215] active:scale-[0.98] border border-[#24314A] text-slate-300 hover:text-red-300 text-xs font-medium transition-[background-color,color,transform] duration-150 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Logs
            </button>
          )}
        </div>
      </div>

      {/* Input Grid: File Upload + Raw Paste */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-200 mb-1">Upload Log File</h3>
            <p className="text-xs text-slate-400 mb-4">Accepts structured, syslog, JSON, or plain-text .txt and .log files.</p>
            <label
              htmlFor="log-file-input"
              className="flex flex-col items-center justify-center border border-dashed border-[#334155] hover:border-blue-500 rounded-lg p-6 text-center cursor-pointer transition-colors duration-150 bg-[#090D16]/60"
            >
              <Upload className="w-6 h-6 text-slate-400 mb-2" />
              <span className="text-sm font-medium text-slate-200">Choose .txt or .log file</span>
              <span className="text-xs text-slate-500 mt-1">Verified locally in real time</span>
              <input
                id="log-file-input"
                type="file"
                accept=".txt,.log,text/plain"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>

          <div className="mt-4 pt-4 border-t border-[#1F2A40] text-xs text-slate-500">
            Filters negated health checks (<code className="text-slate-300">0 critical errors</code>) and self-recovered transient retries automatically.
          </div>
        </div>

        <div className="lg:col-span-2 bg-[#111827] border border-[#1F2A40] rounded-lg p-5">
          <label htmlFor="raw-log-textarea" className="block text-sm font-semibold text-slate-200 mb-2">
            Paste Raw Logs
          </label>
          <textarea
            id="raw-log-textarea"
            rows={9}
            value={currentLogs}
            onChange={(e) => onUpdateLogs(e.target.value)}
            placeholder="2024-01-15 09:25:01 ERROR Connection timeout: unable to reach VPN server"
            className="w-full rounded-lg bg-[#090D16] border border-[#24314A] p-3.5 font-mono text-xs leading-relaxed text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-blue-500 transition-colors duration-150"
          />
        </div>
      </div>

      {/* Live Criticality Verification + Stats Preview */}
      {lines.length > 0 ? (
        <div
          key={`parsed-${verdict}-${analysis.criticality.severity_score}`}
          className="space-y-4 animate-view-enter"
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-4">
              <p className="text-xs text-slate-400">Total Lines</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-100">{lines.length}</p>
            </div>
            <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-4">
              <p className="text-xs text-slate-400">Active Errors</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-amber-400">
                {analysis.errors.length}
              </p>
            </div>
            <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-4">
              <p className="text-xs text-slate-400">Active Warnings</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-200">
                {analysis.warnings.length}
              </p>
            </div>
            <div
              className={`border rounded-lg p-4 transition-colors duration-150 ${
                analysis.criticality.is_critical
                  ? 'bg-[#2A1215] border-red-500/60'
                  : 'bg-[#111827] border-[#1F2A40]'
              }`}
            >
              <p className="text-xs text-slate-300">Severity Score</p>
              <p className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${verdictTone.score}`}>
                {analysis.criticality.severity_score}/100
              </p>
            </div>
          </div>

          {/* Live Criticality Verdict & Summarized Issue */}
          <div className={`border rounded-lg p-4 space-y-2 transition-colors duration-150 ${verdictTone.container}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className={`inline-flex items-center gap-2 text-sm font-semibold ${verdictTone.title}`}>
                <VerdictIcon className="w-4 h-4 shrink-0" />
                <span>Verification Verdict: {verdict}</span>
              </div>
              {analysis.affected_components.length > 0 && (
                <span className="text-xs text-slate-400">
                  Components: {analysis.affected_components.join(' · ')}
                </span>
              )}
            </div>
            <p className={`text-sm leading-relaxed ${verdictTone.body}`}>
              {analysis.issue_summary}
            </p>
            {analysis.criticality.false_positive_filtered.length > 0 && (
              <p className="text-xs text-emerald-300/90 pt-1">
                False-positive guard filtered {analysis.criticality.false_positive_filtered.length} benign or self-recovered entry(s).
              </p>
            )}
          </div>

          <div className="bg-[#111827] border border-[#1F2A40] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1F2A40] flex items-center justify-between text-xs text-slate-400">
              <span className="font-medium text-slate-200">Raw Log Preview (First 20 Lines)</span>
              <span className="font-mono tabular-nums">
                Clusters: {analysis.failure_clusters.length} · Recurring: {analysis.recurring_errors.length}
              </span>
            </div>
            <pre className="p-4 text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed bg-[#090D16]/70">
              {lines.slice(0, 20).join('\n')}
            </pre>
          </div>
        </div>
      ) : (
        <div
          key="empty-logs"
          className="bg-[#172033]/60 border border-[#24314A] rounded-lg p-4 flex items-start gap-3 text-sm text-amber-200 animate-view-enter"
        >
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            No logs provided yet. Paste system logs or select a sample above so the verification engine can confirm whether the incident is critical or non-critical.
          </span>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onProceedToAnalysis}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white text-sm font-medium transition-[background-color,transform] duration-150 whitespace-nowrap"
        >
          Proceed to Analysis
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
