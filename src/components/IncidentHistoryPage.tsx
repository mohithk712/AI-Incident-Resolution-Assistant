import { CheckCircle2, ChevronDown, ChevronUp, ExternalLink, Search, ShieldAlert } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import type { FinalReport } from '../types/incident';

interface IncidentHistoryPageProps {
  history: FinalReport[];
  onOpenReport: (report: FinalReport) => void;
  onNavigate: (tab: string) => void;
}

export function IncidentHistoryPage({
  history,
  onOpenReport,
  onNavigate,
}: IncidentHistoryPageProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | 'Resolved' | 'Escalated' | 'Failed'>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(history[0]?.report_id ?? null);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(history.map((r) => r.category))).sort()],
    [history]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((item) => {
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (q && !`${item.report_id} ${item.ticket} ${item.root_cause} ${item.category}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [history, statusFilter, categoryFilter, searchQuery]);

  const total = history.length;
  const resolvedCount = history.filter((r) => r.status === 'Resolved').length;
  const escalatedCount = history.filter((r) => r.status === 'Escalated').length;
  const avgConfidence = total > 0 ? history.reduce((acc, r) => acc + r.rca_confidence, 0) / total : 0;

  if (history.length === 0) {
    return (
      <div className="max-w-2xl bg-[#111827] border border-[#1F2A40] rounded-lg p-8 space-y-4">
        <h2 className="text-base font-semibold text-slate-100">Incident History is Empty</h2>
        <p className="text-sm text-slate-400">
          Completed incident analyses will appear here with filtering by status, category, and full JSON inspection.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('submit')}
          className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
        >
          Submit First Ticket
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-100">Incident History</h2>
        <p className="mt-1 text-sm text-slate-400">
          Audit past multi-agent incident resolutions, filter by outcome or category, and expand full report records.
        </p>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-4">
          <p className="text-xs text-slate-400">Total Analyzed</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-100">{total}</p>
        </div>
        <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-4">
          <p className="text-xs text-slate-400">Resolved</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-emerald-400">{resolvedCount}</p>
        </div>
        <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-4">
          <p className="text-xs text-slate-400">Escalated</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-red-400">{escalatedCount}</p>
        </div>
        <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-4">
          <p className="text-xs text-slate-400">Avg Confidence</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-amber-400">
            {Math.round(avgConfidence * 100)}%
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search incident history"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Report ID, ticket, or root cause..."
            className="w-full rounded-md bg-[#090D16] border border-[#24314A] pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-[#24314A] rounded-md" role="group" aria-label="Filter by Status">
          {(['All', 'Resolved', 'Escalated', 'Failed'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === status
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by Category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-md bg-[#090D16] border border-[#24314A] px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              Category: {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Filterable Table with Expandable Row Details */}
      <div className="bg-[#111827] border border-[#1F2A40] rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">
            No historical incidents match your active filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#1F2A40] text-xs font-medium text-slate-400">
                  <th className="py-3 px-5">Report ID</th>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Ticket</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Confidence</th>
                  <th className="py-3 px-5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2A40]">
                {filtered.map((item) => {
                  const isExpanded = expandedId === item.report_id;
                  return (
                    <Fragment key={item.report_id}>
                      <tr className="hover:bg-[#172033]/60 transition-colors">
                        <td className="py-3.5 px-5 font-mono text-xs text-slate-200 whitespace-nowrap">
                          {item.report_id}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-400 whitespace-nowrap">
                          {item.timestamp}
                        </td>
                        <td className="py-3.5 px-4 text-slate-200 max-w-sm truncate">{item.ticket}</td>
                        <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">{item.category}</td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                              item.status === 'Resolved'
                                ? 'text-emerald-400'
                                : item.status === 'Escalated'
                                  ? 'text-red-400'
                                  : 'text-amber-400'
                            }`}
                          >
                            {item.status === 'Resolved' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <ShieldAlert className="w-3.5 h-3.5" />
                            )}
                            {item.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-200 whitespace-nowrap">
                          {Math.round(item.rca_confidence * 100)}%
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : item.report_id)}
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
                          >
                            {isExpanded ? 'Collapse' : 'Expand'}
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-[#0B1120]">
                          <td colSpan={7} className="p-5">
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
                              <div className="lg:col-span-2 space-y-2">
                                <p className="text-slate-400 font-medium">Identified Root Cause</p>
                                <p className="text-sm text-slate-100">{item.root_cause}</p>
                                {item.status === 'Resolved' ? (
                                  <p className="text-emerald-300 pt-1">
                                    Resolution: {item.solution}
                                  </p>
                                ) : (
                                  <p className="text-red-300 pt-1">
                                    Escalation: {item.escalation_details?.escalation_level} · {item.escalation_details?.assigned_team} — {item.escalation_details?.escalation_reason}
                                  </p>
                                )}
                              </div>
                              <div className="flex flex-col justify-between items-start lg:items-end gap-3">
                                <div className="font-mono text-slate-400 space-y-1 lg:text-right">
                                  <div>Errors: {item.log_summary.total_errors} · Critical: {item.log_summary.critical_issues.length}</div>
                                  <div>Similar KB Matches: {item.similar_incidents_found}</div>
                                  <div>Runtime: {item.execution_time_seconds.toFixed(2)}s</div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onOpenReport(item)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors"
                                >
                                  Open Full Report
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
