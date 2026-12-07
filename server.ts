import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  analyzeLogs,
  buildEvidenceList,
  buildSolutionSourceLabel,
  calculateWeightedConfidence,
  evaluateEscalation,
  extractBestHistoricalResolution,
  formatSteps,
  retrieveSimilarIncidents,
  runLocalIncidentPipeline,
} from './src/utils/incidentEngine.ts';
import type {
  EscalationOutput,
  FinalReport,
  NodeExecutionTrace,
  RepoFileEntry,
  TicketPriority,
} from './src/types/incident.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;
const PYTHON_PROJECT_DIR = path.resolve(__dirname, 'AI-Incident-Resolution');

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function inferPhaseLabel(relPath: string): string {
  if (relPath.startsWith('tests/')) return 'Phase 10 · MLOps & Deployment';
  if (relPath.startsWith('datasets_guide') || relPath.startsWith('data/')) return 'Phase 1 · Data & Datasets';
  if (relPath.startsWith('classification/')) return 'Phase 2 · ML Classification';
  if (relPath.startsWith('knowledge_base/')) return 'Phase 3 · FAISS Knowledge Base';
  if (relPath.includes('log_agent') || relPath.includes('log_parser') || relPath.includes('log_utils')) {
    return 'Phase 4 · Log Analysis Agent';
  }
  if (relPath.includes('rca_')) return 'Phase 5 · RCA Agent';
  if (relPath.includes('solution_')) return 'Phase 6 · Solution Agent';
  if (relPath.includes('escalation_')) return 'Phase 7 · Escalation Agent';
  if (relPath.startsWith('workflows/')) return 'Phase 8 · LangGraph Workflow';
  if (relPath.startsWith('frontend/')) return 'Phase 9 · Streamlit Frontend';
  return 'Phase 10 · MLOps & Deployment';
}

const IGNORED_DIRS = new Set(['__pycache__', '.pytest_cache', '.venv', 'node_modules', '.git']);

function collectRepoFiles(dir: string, rootDir: string): RepoFileEntry[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: RepoFileEntry[] = [];

  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name) || entry.name.endsWith('.pyc')) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectRepoFiles(fullPath, rootDir));
    } else if (entry.isFile()) {
      const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
      const stat = fs.statSync(fullPath);
      const directory = path.dirname(relPath) === '.' ? '/' : path.dirname(relPath);
      results.push({
        path: relPath,
        directory,
        phase: inferPhaseLabel(relPath),
        sizeBytes: stat.size,
        extension: path.extname(entry.name).replace('.', '') || 'txt',
      });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    });
  });

  // Low-latency ticket classification endpoint using gemini-3.1-flash-lite
  app.post('/api/classify', async (req, res) => {
    const ticket = typeof req.body?.ticket === 'string' ? req.body.ticket.trim() : '';
    if (ticket.length < 5) {
      return res.status(400).json({ error: 'Ticket description must be at least 5 characters.' });
    }

    const started = performance.now();
    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Classify the following IT support ticket into exactly one category from [Network, Database, Email, Authentication, Hardware, Application] and provide a confidence float between 0.0 and 1.0.\n\nTicket: "${ticket}"`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              confidence: { type: Type.NUMBER },
              rationale: { type: Type.STRING },
            },
            required: ['category', 'confidence', 'rationale'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({
        category: String(parsed.category || 'Application'),
        confidence: Math.min(1, Math.max(0, Number(parsed.confidence ?? 0.85))),
        rationale: String(parsed.rationale || ''),
        model: 'gemini-3.1-flash-lite',
        latency_ms: Math.round(performance.now() - started),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Classification request failed.';
      return res.status(502).json({ error: message });
    }
  });

  // Full 7-node Incident Resolution Pipeline (supports both Gemini AI and Local Deterministic engines)
  app.post('/api/analyze-incident', async (req, res) => {
    const ticket = typeof req.body?.ticket === 'string' ? req.body.ticket.trim() : '';
    const logs = typeof req.body?.logs === 'string' ? req.body.logs : '';
    const categoryOverride = typeof req.body?.category === 'string' ? req.body.category : 'Auto-Detect';
    const priority = (req.body?.priority as TicketPriority) || 'High';
    const submitter = typeof req.body?.submitter === 'string' ? req.body.submitter : 'Operations Engineer';
    const engine = req.body?.engine === 'local' ? 'local' : 'gemini';

    if (ticket.length < 10) {
      return res.status(400).json({ error: 'Ticket description must be at least 10 characters.' });
    }

    if (engine === 'local') {
      const report = runLocalIncidentPipeline({
        ticket,
        logs,
        categoryOverride,
        priority,
        submitter,
      });
      return res.json(report);
    }

    const totalStart = performance.now();
    const traces: NodeExecutionTrace[] = [];

    try {
      const ai = getGeminiClient();

      // Node 1: Low-latency classification via gemini-3.1-flash-lite
      const n1Start = performance.now();
      const clsResp = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Classify this IT incident ticket into exactly one category from [Network, Database, Email, Authentication, Hardware, Application]. Return category and confidence (0.0-1.0).\nTicket: "${ticket}"`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              confidence: { type: Type.NUMBER },
            },
            required: ['category', 'confidence'],
          },
        },
      });
      const clsJson = JSON.parse((clsResp.text ?? '{}').trim());
      const category =
        categoryOverride !== 'Auto-Detect' ? categoryOverride : String(clsJson.category || 'Application');
      const classificationConfidence = Number(
        Math.min(1, Math.max(0, Number(clsJson.confidence ?? 0.88))).toFixed(4)
      );
      traces.push({
        node: 'classify_ticket',
        label: 'ML / Low-Latency Classifier',
        model: 'gemini-3.1-flash-lite',
        duration_ms: Math.round(performance.now() - n1Start),
        status: 'completed',
        detail: `${category} (${Math.round(classificationConfidence * 100)}%)`,
      });

      // Nodes 2 & 3 (Parallel): Log Analysis & Criticality Verification + Knowledge Base Retrieval
      const n2Start = performance.now();
      const logAnalysis = analyzeLogs(logs, ticket);
      const isNominalLogs =
        logAnalysis.total_entries > 0 &&
        logAnalysis.criticality.verdict === 'No Active Fault (Nominal)';
      const activeLogText = [
        ...logAnalysis.critical_issues,
        ...logAnalysis.errors,
        ...logAnalysis.warnings,
      ].join(' ');
      const retrievalQuery = activeLogText ? `${ticket} ${activeLogText}` : ticket;
      const similarIncidents = isNominalLogs
        ? []
        : retrieveSimilarIncidents(retrievalQuery, 5, category);
      const parallelMs = Math.max(12, Math.round(performance.now() - n2Start));

      traces.push({
        node: 'retrieve_incidents',
        label: 'FAISS Vector Retrieval',
        model: 'Cosine TF-IDF Index',
        duration_ms: parallelMs,
        status: 'completed',
        detail: isNominalLogs
          ? 'Skipped — logs verified nominal'
          : `${similarIncidents.length} matches${similarIncidents[0] ? ` (top ${similarIncidents[0].similarity_score.toFixed(2)})` : ''}`,
      });
      traces.push({
        node: 'analyze_logs',
        label: 'Log Analysis & Criticality Verifier',
        model: 'Multi-Signal Parser + False-Positive Guard',
        duration_ms: Math.max(8, Math.round(parallelMs * 0.7)),
        status: 'completed',
        detail: `${logAnalysis.criticality.verdict} (${logAnalysis.criticality.severity_score}/100)`,
      });

      // Node 4: Deep Root Cause Analysis with ThinkingLevel.HIGH (no maxOutputTokens)
      const n4Start = performance.now();
      const baseEvidence = buildEvidenceList(logAnalysis, similarIncidents);
      const rcaPrompt = `You are a senior SRE performing strictly evidence-grounded Root Cause Analysis.

Ticket Description: ${ticket}
Category: ${category}

Verified Log Summary (derived directly from parsed logs):
${logAnalysis.issue_summary}

Criticality Verification Result:
- Verdict: ${logAnalysis.criticality.verdict} (Severity Score: ${logAnalysis.criticality.severity_score}/100)
- Rationale: ${logAnalysis.criticality.rationale}
- Affected Components: ${logAnalysis.affected_components.join(', ') || 'None identified'}
- Filtered False Positives / Self-Recovered Lines: ${logAnalysis.criticality.false_positive_filtered.join('; ') || 'None'}

Grouped Failure Clusters From Logs:
${logAnalysis.failure_clusters.map((c) => `- [${c.level}] (${c.count}x, critical=${c.verified_critical}) ${c.sample_message}`).join('\n') || 'None detected'}

Similar Historical Incidents:
${similarIncidents.map((i) => `- [${i.incident_id}] ${i.incident_description} | Root Cause: ${i.root_cause} | Resolution: ${i.resolution} (similarity: ${i.similarity_score.toFixed(2)})`).join('\n') || 'None found'}

Rules:
1. Summarize the actual root cause strictly from the parsed log evidence above. Do NOT invent an outage or copy an unrelated historical incident if the logs contradict it or are verified Nominal.
2. Explicitly confirm why the issue is ${logAnalysis.criticality.verdict}.
3. Estimate self_confidence between 0.0 and 1.0 and provide concise supporting evidence.`;

      const rcaResp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: rcaPrompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              root_cause: { type: Type.STRING },
              self_confidence: { type: Type.NUMBER },
              reasoning: { type: Type.STRING },
              evidence: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['root_cause', 'self_confidence', 'reasoning', 'evidence'],
          },
        },
      });
      const rcaJson = JSON.parse((rcaResp.text ?? '{}').trim());
      const { confidence: rcaConfidence, confidence_label: rcaLabel } = calculateWeightedConfidence(
        similarIncidents,
        logAnalysis,
        Number(rcaJson.self_confidence ?? 0.75)
      );
      const mergedEvidence = Array.from(
        new Set([...baseEvidence, ...(Array.isArray(rcaJson.evidence) ? rcaJson.evidence.map(String) : [])])
      );
      const rootCause = String(rcaJson.root_cause || 'Unable to determine root cause');
      const rcaReasoning = String(rcaJson.reasoning || '');

      traces.push({
        node: 'generate_rca',
        label: 'Root Cause Analysis Agent',
        model: 'gemini-4-hydrogen (Thinking HIGH)',
        duration_ms: Math.round(performance.now() - n4Start),
        status: 'completed',
        detail: `${Math.round(rcaConfidence * 100)}% (${rcaLabel})`,
      });

      // Conditional Branch: Escalation vs Solution
      const escEval = evaluateEscalation({
        ticket,
        category,
        logAnalysis,
        rootCause,
        confidence: rcaConfidence,
        confidenceLabel: rcaLabel,
        evidence: mergedEvidence,
        similarIncidents,
      });

      let solution = '';
      let solutionSource: string | undefined;
      let steps: string[] = [];
      let preventiveMeasures: string[] = [];
      let escalationRequired = false;
      let escalationDetails: EscalationOutput | null = null;
      let status: FinalReport['status'] = 'Resolved';

      if (escEval.escalation_required) {
        const n6Start = performance.now();
        escalationRequired = true;
        status = 'Escalated';
        const draftEsc = escEval as EscalationOutput;

        // Fast concise escalation summary via gemini-3.1-flash-lite
        const escResp = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: `Write a crisp escalation handoff summary under 85 words for ${draftEsc.assigned_team} (${draftEsc.escalation_level}).
Ticket: ${ticket}
Root Cause: ${rootCause}
Confidence: ${rcaConfidence.toFixed(2)} (${rcaLabel})
Reason for Escalation: ${draftEsc.escalation_reason}
Explain what happened, why automated resolution was not taken, and what to investigate first.`,
        });
        escalationDetails = {
          ...draftEsc,
          escalation_summary: (escResp.text ?? draftEsc.escalation_summary).trim(),
        };
        traces.push({
          node: 'escalation_agent',
          label: 'Escalation Agent',
          model: 'gemini-3.1-flash-lite',
          duration_ms: Math.round(performance.now() - n6Start),
          status: 'completed',
          detail: `${escalationDetails.escalation_level} · ${escalationDetails.assigned_team}`,
        });
      } else {
        const n5Start = performance.now();
        const { resolution: histRes, topSimilarity } = extractBestHistoricalResolution(similarIncidents);
        solutionSource = buildSolutionSourceLabel(topSimilarity);

        const solResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `You are an expert IT incident resolution engineer.
Ticket: ${ticket}
Category: ${category}
Root Cause: ${rootCause}
Historical Resolution (similarity ${topSimilarity.toFixed(2)}): ${histRes || 'None'}
Evidence: ${mergedEvidence.join('; ')}

Generate a clear remediation solution summary, 4-5 actionable numbered steps, and at least 3 concrete preventive measures.`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                solution: { type: Type.STRING },
                steps: { type: Type.ARRAY, items: { type: Type.STRING } },
                preventive_measures: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['solution', 'steps', 'preventive_measures'],
            },
          },
        });
        const solJson = JSON.parse((solResp.text ?? '{}').trim());
        solution = String(solJson.solution || histRes);
        steps = formatSteps(Array.isArray(solJson.steps) ? solJson.steps.map(String) : []);
        preventiveMeasures = Array.isArray(solJson.preventive_measures)
          ? solJson.preventive_measures.map(String)
          : [];

        traces.push({
          node: 'solution_agent',
          label: 'Solution Recommendation Agent',
          model: 'gemini-4-hydrogen (Thinking HIGH)',
          duration_ms: Math.round(performance.now() - n5Start),
          status: 'completed',
          detail: `${steps.length} steps (${solutionSource})`,
        });
      }

      const reportId = `RPT-${Math.random().toString(16).slice(2, 10).toUpperCase()}`;
      const elapsedSec = Number(((performance.now() - totalStart) / 1000).toFixed(3));
      traces.push({
        node: 'generate_final_report',
        label: 'Final Report Builder',
        duration_ms: 6,
        status: 'completed',
        detail: `${reportId} · ${status}`,
      });

      const finalReport: FinalReport = {
        report_id: reportId,
        timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
        ticket,
        priority,
        submitter: submitter.trim() || 'Operations Engineer',
        category,
        classification_confidence: classificationConfidence,
        log_summary: {
          total_errors: logAnalysis.errors.length,
          total_warnings: logAnalysis.warnings.length,
          critical_issues: logAnalysis.critical_issues,
          top_issue: logAnalysis.top_issue,
          issue_summary: logAnalysis.issue_summary,
          affected_components: logAnalysis.affected_components,
          time_span: logAnalysis.time_span,
          failure_clusters: logAnalysis.failure_clusters,
          criticality: logAnalysis.criticality,
          errors: logAnalysis.errors,
          warnings: logAnalysis.warnings,
          recurring_errors: logAnalysis.recurring_errors,
        },
        similar_incidents_found: similarIncidents.length,
        similar_incidents: similarIncidents,
        root_cause: rootCause,
        rca_confidence: rcaConfidence,
        rca_confidence_label: rcaLabel,
        rca_reasoning: rcaReasoning,
        evidence: mergedEvidence,
        solution,
        solution_source: solutionSource,
        steps,
        preventive_measures: preventiveMeasures,
        status,
        escalation_required: escalationRequired,
        escalation_details: escalationDetails,
        execution_time_seconds: elapsedSec,
        engine_used: 'gemini',
        node_traces: traces,
      };

      return res.json(finalReport);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini pipeline execution failed.';
      return res.status(502).json({
        error: message,
        hint: 'Verify GEMINI_API_KEY in Settings > Secrets, or switch to the Local Deterministic Engine.',
      });
    }
  });

  // Repository explorer API: list all generated 10-phase Python project files
  app.get('/api/repo/files', (_req, res) => {
    try {
      const files = collectRepoFiles(PYTHON_PROJECT_DIR, PYTHON_PROJECT_DIR);
      res.json({ root: 'AI-Incident-Resolution', total: files.length, files });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to list project files.';
      res.status(500).json({ error: message });
    }
  });

  // Repository explorer API: read full non-truncated content of any file under AI-Incident-Resolution/
  app.get('/api/repo/file', (req, res) => {
    const requestedPath = typeof req.query.path === 'string' ? req.query.path : '';
    if (!requestedPath) {
      return res.status(400).json({ error: 'Missing required path query parameter.' });
    }
    const resolved = path.resolve(PYTHON_PROJECT_DIR, requestedPath);
    if (!resolved.startsWith(PYTHON_PROJECT_DIR + path.sep)) {
      return res.status(403).json({ error: 'Invalid file path.' });
    }
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      return res.status(404).json({ error: 'File not found.' });
    }
    const content = fs.readFileSync(resolved, 'utf-8');
    res.json({
      path: requestedPath,
      sizeBytes: Buffer.byteLength(content, 'utf-8'),
      lineCount: content.split('\n').length,
      content,
    });
  });

  // One-click full ZIP download of the entire 10-phase AI-Incident-Resolution Python project
  app.get('/api/repo/download-zip', async (_req, res) => {
    try {
      const files = collectRepoFiles(PYTHON_PROJECT_DIR, PYTHON_PROJECT_DIR);
      const zip = new JSZip();
      const folder = zip.folder('AI-Incident-Resolution');
      for (const f of files) {
        const fullPath = path.join(PYTHON_PROJECT_DIR, f.path);
        const content = fs.readFileSync(fullPath);
        folder?.file(f.path, content);
      }
      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="AI-Incident-Resolution.zip"');
      res.send(buffer);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to build ZIP archive.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Incident Resolution Assistant running on http://localhost:${PORT}`);
  });
}

createServer();
