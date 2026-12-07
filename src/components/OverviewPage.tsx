import { ArrowRight, CheckCircle2, FileCode2, Play, ShieldAlert } from 'lucide-react';
import type { FinalReport } from '../types/incident';
import { WorkflowDiagram } from './WorkflowDiagram';

interface OverviewPageProps {
  history: FinalReport[];
  onNavigate: (tab: string) => void;
  onOpenReport: (report: FinalReport) => void;
}

export function OverviewPage({ history, onNavigate, onOpenReport }: OverviewPageProps) {
  const total = history.length;
  const resolved = history.filter((r) => r.status === 'Resolved').length;
  const escalated = history.filter((r) => r.status === 'Escalated').length;
  const avgConfidence =
    total > 0 ? history.reduce((sum, r) => sum + r.rca_confidence, 0) / total : 0;

  return (
    <div className="space-y-8">
      {/* KPI Strip */}
      <section aria-label="Operational KPIs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-5">
            <p className="text-xs font-medium text-slate-400">Total Incidents Analyzed</p>
            <p className="mt-2 text-3xl font-semibold text-slate-50 font-mono tabular-nums">{total}</p>
            <p className="mt-1.5 text-xs text-slate-500">Tracked across active session</p>
          </div>

          <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-5">
            <p className="text-xs font-medium text-slate-400">Auto-Resolved</p>
            <p className="mt-2 text-3xl font-semibold text-emerald-400 font-mono tabular-nums">{resolved}</p>
            <p className="mt-1.5 text-xs text-slate-500">
              {total > 0 ? `${Math.round((resolved / total) * 100)}% automated resolution rate` : 'No incidents yet'}
            </p>
          </div>

          <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-5">
            <p className="text-xs font-medium text-slate-400">Escalated to Engineers</p>
            <p className="mt-2 text-3xl font-semibold text-red-400 font-mono tabular-nums">{escalated}</p>
            <p className="mt-1.5 text-xs text-slate-500">Confidence &lt; 0.80 or CRITICAL</p>
          </div>

          <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-5">
            <p className="text-xs font-medium text-slate-400">Average RCA Confidence</p>
            <p className="mt-2 text-3xl font-semibold text-amber-400 font-mono tabular-nums">
              {Math.round(avgConfidence * 100)}%
            </p>
            <p className="mt-1.5 text-xs text-slate-500">Weighted 0.40 / 0.30 / 0.30</p>
          </div>
        </div>
      </section>

      {/* Main Architecture + Quick Start Split */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-stretch">
        <div className="xl:col-span-2 bg-[#111827] border border-[#1F2A40] rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
              <h2 className="text-base font-semibold text-slate-100">
                LangGraph Multi-Agent Orchestration Pipeline
              </h2>
              <span className="text-xs font-mono text-slate-400">
                workflows/incident_graph.mmd · 7 Nodes
              </span>
            </div>
            <p className="text-sm text-slate-400 mb-4 max-w-2xl">
              Parallel fan-out executes FAISS Historical Retrieval and Log Severity Analysis concurrently
              before calibrating Root Cause Analysis and branching at the 0.80 confidence gate.
            </p>
            <WorkflowDiagram traces={history[0]?.node_traces} />
          </div>
          <div className="mt-4 pt-4 border-t border-[#1F2A40] flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
            <span>Fast Low-Latency Triage · Deep High-Thinking Root Cause &amp; Remediation</span>
            <button
              type="button"
              onClick={() => onNavigate('codebase')}
              className="inline-flex items-center gap-1.5 text-blue-400 hover:text-blue-300 font-medium transition-colors whitespace-nowrap"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              Inspect 10-Phase Python Repo
            </button>
          </div>
        </div>

        <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100 mb-1">Guided Resolution Flow</h2>
            <p className="text-xs text-slate-400 mb-5">
              Follow the 5 operational stages or explore the full Python MLOps codebase.
            </p>
            <ol className="space-y-3.5 text-sm">
              {[
                { step: '01', title: 'Submit Incident Ticket', desc: 'Enter symptoms or load an example ticket', tab: 'submit' },
                { step: '02', title: 'Upload System Logs', desc: 'Drop .txt/.log telemetry or load sample logs', tab: 'logs' },
                { step: '03', title: 'Run Multi-Agent Analysis', desc: 'Execute parallel KB retrieval, log parsing & RCA', tab: 'run' },
                { step: '04', title: 'Review & Export Report', desc: 'Inspect evidence, steps/escalation & export JSON/PDF', tab: 'report' },
                { step: '05', title: 'Audit Datasets & Python Stack', desc: 'Browse Phase 1 datasets & download all 10 phases', tab: 'codebase' },
              ].map((item) => (
                <li key={item.step}>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.tab)}
                    className="w-full text-left flex items-start gap-3 p-2.5 rounded-md hover:bg-[#172033] transition-colors group"
                  >
                    <span className="font-mono text-xs text-blue-400 pt-0.5 shrink-0">{item.step}.</span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-medium text-slate-200 group-hover:text-white">
                        {item.title}
                      </span>
                      <span className="block text-xs text-slate-400 mt-0.5">{item.desc}</span>
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-600 group-hover:text-blue-400 mt-0.5 shrink-0 transition-colors" />
                  </button>
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-6 pt-4 border-t border-[#1F2A40]">
            <button
              type="button"
              onClick={() => onNavigate('submit')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
            >
              <Play className="w-4 h-4" />
              Start New Incident Analysis
            </button>
          </div>
        </div>
      </section>

      {/* Recent Runs Table */}
      <section className="bg-[#111827] border border-[#1F2A40] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#1F2A40] flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-100">Recent Incident Runs</h2>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap"
          >
            View All History
          </button>
        </div>

        {history.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            No incident runs recorded yet. Submit a ticket to begin.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1F2A40] text-xs font-medium text-slate-400">
                  <th className="py-3 px-6">Report ID</th>
                  <th className="py-3 px-4">Ticket Description</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">RCA Confidence</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2A40] text-sm">
                {history.slice(0, 5).map((item) => (
                  <tr key={item.report_id} className="hover:bg-[#172033]/70 transition-colors">
                    <td className="py-3.5 px-6 font-mono text-xs text-slate-300 whitespace-nowrap">
                      {item.report_id}
                    </td>
                    <td className="py-3.5 px-4 text-slate-200 max-w-md truncate">{item.ticket}</td>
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
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenReport(item)}
                        className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
                      >
                        Inspect Report
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
