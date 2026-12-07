import { ExternalLink, Loader2, Sparkles, Trophy } from 'lucide-react';
import { useState } from 'react';
import { PHASE_1_DATASETS, PHASE_2_MODEL_COMPARISON } from '../data/knowledgeBase';
import type { DatasetEntry } from '../types/incident';
import { classifyTicketLocal } from '../utils/incidentEngine';

const USE_CASES: Array<'All' | DatasetEntry['useCase']> = [
  'All',
  'IT Support Tickets',
  'Incident Management',
  'Log Analysis',
  'Root Cause Analysis',
];

export function DatasetsAndMLPage() {
  const [selectedUseCase, setSelectedUseCase] = useState<'All' | DatasetEntry['useCase']>('All');
  const [testInput, setTestInput] = useState('VPN not working after update');
  const [clsLoading, setClsLoading] = useState(false);
  const [clsError, setClsError] = useState<string | null>(null);
  const [clsResult, setClsResult] = useState<{
    category: string;
    confidence: number;
    rationale?: string;
    model: string;
    latency_ms: number;
  } | null>(null);

  const filteredDatasets =
    selectedUseCase === 'All'
      ? PHASE_1_DATASETS
      : PHASE_1_DATASETS.filter((d) => d.useCase === selectedUseCase);

  const handleLiveClassify = async (mode: 'gemini' | 'local') => {
    const clean = testInput.trim();
    if (clean.length < 5) {
      setClsError('Enter at least 5 characters to run ticket classification.');
      return;
    }
    setClsError(null);

    if (mode === 'local') {
      const start = performance.now();
      const pred = classifyTicketLocal(clean);
      setClsResult({
        category: pred.category,
        confidence: pred.confidence,
        rationale: 'Predicted locally via TF-IDF keyword feature weights mirroring Phase 2.',
        model: 'Local TF-IDF Classifier',
        latency_ms: Math.max(1, Math.round(performance.now() - start)),
      });
      return;
    }

    setClsLoading(true);
    try {
      const resp = await fetch('/api/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket: clean }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setClsError(data.error || 'Low-latency classification failed.');
      } else {
        setClsResult(data);
      }
    } catch (err) {
      setClsError(err instanceof Error ? err.message : 'Network error calling /api/classify.');
    } finally {
      setClsLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Phase 1: Public Datasets Catalog */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-100">Phase 1 · Curated Public Datasets</h2>
            <p className="mt-1 text-sm text-slate-400">
              Free, publicly accessible datasets from Kaggle, GitHub, UCI ML Repository, and Hugging Face with dual-purpose mapping.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#111827] border border-[#1F2A40] rounded-lg" role="group" aria-label="Filter datasets by use case">
            {USE_CASES.map((uc) => (
              <button
                key={uc}
                type="button"
                onClick={() => setSelectedUseCase(uc)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedUseCase === uc
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {uc}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredDatasets.map((ds) => (
            <article
              key={ds.id}
              className="bg-[#111827] border border-[#1F2A40] rounded-lg p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-blue-400">
                      {ds.useCase} · {ds.source}
                    </p>
                    <h3 className="mt-1 text-base font-semibold text-slate-100">{ds.name}</h3>
                  </div>
                  <a
                    href={ds.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-blue-400 shrink-0 transition-colors"
                  >
                    Open Source
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                <p className="text-sm text-slate-300 leading-relaxed">{ds.description}</p>

                <div className="text-xs text-slate-400">
                  <span className="font-medium text-slate-300">Columns: </span>
                  <span className="font-mono">{ds.columns.join(', ')}</span>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">
                  <span className="font-medium text-slate-300">Why Suitable: </span>
                  {ds.suitability}
                </p>
              </div>

              {ds.dualPurpose && (
                <div className="pt-3 border-t border-[#1F2A40] text-xs font-medium text-emerald-400">
                  {ds.dualPurpose}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* Phase 2: ML Classifier Comparison & Live Tester */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Phase 2 · ML Ticket Classification Benchmark</h2>
          <p className="mt-1 text-sm text-slate-400">
            5-fold Stratified Cross-Validation &amp; GridSearchCV comparison across XGBoost, Random Forest, and LightGBM (saved via joblib).
          </p>
        </div>

        <div className="bg-[#111827] border border-[#1F2A40] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#1F2A40] text-xs font-medium text-slate-400">
                  <th className="py-3.5 px-6">Model</th>
                  <th className="py-3.5 px-4 text-right">Accuracy</th>
                  <th className="py-3.5 px-4 text-right">Precision</th>
                  <th className="py-3.5 px-4 text-right">Recall</th>
                  <th className="py-3.5 px-4 text-right">F1-Score (Weighted)</th>
                  <th className="py-3.5 px-4 text-right">5-Fold CV F1</th>
                  <th className="py-3.5 px-6">Best Tuned Parameters</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2A40]">
                {PHASE_2_MODEL_COMPARISON.map((row) => (
                  <tr
                    key={row.model}
                    className={row.isBest ? 'bg-[#0D261C]/35' : 'hover:bg-[#172033]/50'}
                  >
                    <td className="py-3.5 px-6 font-medium text-slate-100 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        {row.isBest && <Trophy className="w-4 h-4 text-emerald-400" />}
                        {row.model}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-200">
                      {(row.accuracy * 100).toFixed(2)}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-200">
                      {(row.precision * 100).toFixed(2)}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-200">
                      {(row.recall * 100).toFixed(2)}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-400">
                      {row.f1Score.toFixed(4)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-300">
                      {row.cvF1Mean.toFixed(4)}
                    </td>
                    <td className="py-3.5 px-6 font-mono text-xs text-slate-400 whitespace-nowrap">
                      {row.bestParams}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Interactive Low-Latency Inference Tester */}
        <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Live Low-Latency Ticket Classification Playground</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Test instant low-latency categorization via the Cloud AI triage endpoint or the local TF-IDF classifier.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <input
              type="text"
              aria-label="Test ticket description"
              value={testInput}
              onChange={(e) => setTestInput(e.target.value)}
              placeholder="Enter a raw ticket description..."
              className="flex-1 min-w-[260px] rounded-lg bg-[#090D16] border border-[#24314A] px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              disabled={clsLoading}
              onClick={() => handleLiveClassify('gemini')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium transition-colors whitespace-nowrap"
            >
              {clsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Classify (Low-Latency AI)
            </button>
            <button
              type="button"
              disabled={clsLoading}
              onClick={() => handleLiveClassify('local')}
              className="px-4 py-2.5 rounded-lg bg-[#172033] hover:bg-[#1E2B44] border border-[#24314A] text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
            >
              Classify (Local TF-IDF)
            </button>
          </div>

          {clsError && (
            <p className="text-xs text-red-400" role="alert">
              {clsError}
            </p>
          )}

          {clsResult && (
            <div className="bg-[#090D16] border border-[#1F2A40] rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <pre className="text-xs font-mono text-emerald-300">
                  {JSON.stringify({ category: clsResult.category, confidence: clsResult.confidence }, null, 2)}
                </pre>
                {clsResult.rationale && <p className="text-xs text-slate-400">{clsResult.rationale}</p>}
              </div>
              <div className="text-right font-mono text-xs text-slate-400">
                <div>{clsResult.model}</div>
                <div className="text-blue-400 tabular-nums">{clsResult.latency_ms} ms</div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
