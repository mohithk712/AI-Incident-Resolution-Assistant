import { AlertCircle, ArrowRight, CheckCircle2, Cpu, Loader2, Play, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { AnalysisEngine, FinalReport, TicketDraft } from '../types/incident';
import { WorkflowDiagram } from './WorkflowDiagram';

interface RunAnalysisPageProps {
  currentTicket: TicketDraft | null;
  currentLogs: string;
  lastReport: FinalReport | null;
  onReportGenerated: (report: FinalReport) => void;
  onNavigate: (tab: string) => void;
}

const PIPELINE_STEPS = [
  { id: 'classify_ticket', label: 'Classifying ticket...' },
  { id: 'retrieve_incidents', label: 'Retrieving similar incidents (parallel)...' },
  { id: 'analyze_logs', label: 'Analyzing system logs (parallel)...' },
  { id: 'generate_rca', label: 'Generating root cause analysis...' },
  { id: 'branch', label: 'Evaluating confidence gate → solution / escalation...' },
  { id: 'generate_final_report', label: 'Building final incident report...' },
];

export function RunAnalysisPage({
  currentTicket,
  currentLogs,
  lastReport,
  onReportGenerated,
  onNavigate,
}: RunAnalysisPageProps) {
  const [engine, setEngine] = useState<AnalysisEngine>('gemini');
  const [isRunning, setIsRunning] = useState(false);
  const [activeStep, setActiveStep] = useState(-1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedReport, setCompletedReport] = useState<FinalReport | null>(null);

  if (!currentTicket) {
    return (
      <div className="max-w-2xl bg-[#111827] border border-[#1F2A40] rounded-lg p-8 space-y-4">
        <div className="flex items-center gap-2.5 text-red-400">
          <AlertCircle className="w-5 h-5" />
          <h2 className="text-base font-semibold">Please submit a ticket first</h2>
        </div>
        <p className="text-sm text-slate-400">
          The LangGraph incident workflow requires an active ticket description before executing classification, FAISS retrieval, and RCA.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('submit')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
        >
          Go to Submit Ticket
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const handleRun = async (selectedEngine: AnalysisEngine = engine) => {
    setIsRunning(true);
    setErrorMsg(null);
    setCompletedReport(null);
    setActiveStep(0);

    const stepInterval = window.setInterval(() => {
      setActiveStep((prev) => (prev < PIPELINE_STEPS.length - 2 ? prev + 1 : prev));
    }, selectedEngine === 'local' ? 140 : 850);

    try {
      const response = await fetch('/api/analyze-incident', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticket: currentTicket.description,
          logs: currentLogs,
          category: currentTicket.category,
          priority: currentTicket.priority,
          submitter: currentTicket.submitter,
          engine: selectedEngine,
        }),
      });

      const data = await response.json();
      window.clearInterval(stepInterval);

      if (!response.ok) {
        setActiveStep(-1);
        setErrorMsg(data.error ? `${data.error}${data.hint ? ` — ${data.hint}` : ''}` : 'Pipeline execution failed.');
        setIsRunning(false);
        return;
      }

      setActiveStep(PIPELINE_STEPS.length - 1);
      setCompletedReport(data as FinalReport);
      onReportGenerated(data as FinalReport);
    } catch (err) {
      window.clearInterval(stepInterval);
      setActiveStep(-1);
      setErrorMsg(err instanceof Error ? err.message : 'Network error running analysis pipeline.');
    } finally {
      setIsRunning(false);
    }
  };

  const progressPercent =
    completedReport ? 100 : activeStep < 0 ? 0 : Math.round(((activeStep + 1) / PIPELINE_STEPS.length) * 92);

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Running Incident Analysis</h2>
          <p className="mt-1 text-sm text-slate-400">
            Execute the 7-node multi-agent pipeline with live stage telemetry and conditional escalation routing.
          </p>
        </div>

        {/* Engine Segmented Selector */}
        <div className="flex items-center gap-1 p-1 bg-[#111827] border border-[#1F2A40] rounded-lg" role="group" aria-label="Inference Engine">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => setEngine('gemini')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              engine === 'gemini'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Cloud AI (Fast Triage + Deep Thinking)
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => setEngine('local')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              engine === 'local'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Local Deterministic ML/KB
          </button>
        </div>
      </div>

      {/* Pre-flight Context Card */}
      <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 min-w-0 flex-1">
          <p className="text-xs font-mono text-slate-400">
            Active Ticket · Priority: {currentTicket.priority} · Category: {currentTicket.category} · Logs:{' '}
            {currentLogs.trim() ? `${currentLogs.split(/\r?\n/).length} lines` : '0 lines'}
          </p>
          <p className="text-sm font-medium text-slate-100">{currentTicket.description}</p>
        </div>

        <button
          type="button"
          disabled={isRunning}
          onClick={() => handleRun(engine)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
        >
          {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {isRunning ? 'Executing Pipeline...' : 'Run 7-Node Analysis'}
        </button>
      </div>

      {/* Progress & Graph Visualization */}
      <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-6 space-y-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">
              {completedReport
                ? `Completed in ${completedReport.execution_time_seconds.toFixed(2)}s`
                : activeStep >= 0
                  ? PIPELINE_STEPS[activeStep].label
                  : 'Ready to execute workflow'}
            </span>
            <span className="font-mono tabular-nums text-slate-400">{progressPercent}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#1E293B] overflow-hidden">
            <div
              style={{
                transformOrigin: 'left center',
                transform: `scaleX(${progressPercent / 100})`,
              }}
              className="h-full w-full bg-blue-500 transition-transform duration-200"
            />
          </div>
        </div>

        <WorkflowDiagram traces={completedReport?.node_traces} activeStepIndex={activeStep} />

        {/* Step List */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
          {PIPELINE_STEPS.map((step, idx) => {
            const isDone = completedReport !== null || (activeStep > idx && isRunning);
            const isCurrent = isRunning && activeStep === idx;
            return (
              <div
                key={step.id}
                className={`px-3.5 py-2.5 rounded-md border text-xs flex items-center gap-2.5 ${
                  isDone
                    ? 'bg-[#0D261C]/60 border-emerald-500/30 text-emerald-200'
                    : isCurrent
                      ? 'bg-[#172554]/60 border-blue-500/50 text-blue-100'
                      : 'bg-[#090D16] border-[#1F2A40] text-slate-400'
                }`}
              >
                {isCurrent ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400 shrink-0" />
                ) : isDone ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <span className="font-mono text-slate-500 shrink-0">0{idx + 1}</span>
                )}
                <span className="truncate">{step.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Error State */}
      {errorMsg && (
        <div
          className="bg-[#2A1215] border border-red-500/50 rounded-lg p-5 space-y-3 animate-view-enter"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-red-300">Pipeline Execution Error</p>
              <p className="text-red-200/80 mt-1">{errorMsg}</p>
            </div>
          </div>
          {engine === 'gemini' && (
            <button
              type="button"
              onClick={() => {
                setEngine('local');
                handleRun('local');
              }}
              className="px-4 py-2 rounded-md bg-[#172033] hover:bg-[#1E2B44] active:scale-[0.98] border border-[#24314A] text-xs font-medium text-slate-100 transition-[background-color,transform] duration-150"
            >
              Run with Local Deterministic ML/KB Engine Instead
            </button>
          )}
        </div>
      )}

      {/* Success Banner */}
      {completedReport && (
        <div className="bg-[#0D261C] border border-emerald-500/40 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4 animate-view-enter">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-emerald-200">
                Analysis Complete · {completedReport.report_id} · {completedReport.status}
              </p>
              <p className="text-xs text-emerald-300/85 mt-0.5">
                Criticality: {completedReport.log_summary.criticality?.verdict ?? 'Verified'} · Category: {completedReport.category} · Confidence: {Math.round(completedReport.rca_confidence * 100)}% ({completedReport.rca_confidence_label}) · {completedReport.execution_time_seconds.toFixed(2)}s
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-sm font-medium transition-[background-color,transform] duration-150 whitespace-nowrap"
          >
            View Full Report
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {!completedReport && !isRunning && lastReport && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="text-xs font-medium text-slate-400 hover:text-blue-400 transition-colors"
          >
            View Previous Report ({lastReport.report_id}) →
          </button>
        </div>
      )}
    </div>
  );
}
