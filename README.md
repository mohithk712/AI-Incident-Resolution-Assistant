# AI Incident Resolution Assistant

An end-to-end IT incident triage, log verification, root cause analysis (RCA), and resolution workbench combining an interactive full-stack TypeScript/React web console with a complete 10-phase Python MLOps and Agentic AI stack.

## Overview

Modern on-call teams deal with alert fatigue, noisy logs, and slow manual triage. This project brings together:

1. **Interactive Web Console (`/src`, `/server.ts`)** — Submit incident tickets, upload or paste raw logs, verify whether an alert is genuinely **Critical**, **Non-Critical**, or a **Nominal / False-Positive** event, run a 7-node analysis pipeline (using either the Cloud AI engine or a deterministic Local ML/KB engine), inspect evidence, and export structured **JSON** or formatted **PDF** reports.
2. **10-Phase Python MLOps & Agentic AI Stack (`/AI-Incident-Resolution`)** — Complete modular Python codebase covering curated public datasets, ML ticket classification (XGBoost, Random Forest, LightGBM), FAISS semantic vector search, LangChain/LangGraph multi-agent orchestration, Streamlit UI, LangSmith tracing, Prometheus + Grafana monitoring, pytest suites, and Docker Compose deployment.

## Architecture

```mermaid
flowchart TD
    A[Incident Ticket + System Logs] --> B[1. Ticket Classification]
    B --> C[2. Semantic Historical Retrieval]
    B --> D[3. Log Summarization & Criticality Verifier]
    C --> E[4. Grounded Root Cause Analysis]
    D --> E
    E -->|Non-Critical or Nominal & High Confidence| F[5. Automated Resolution / Closure Plan]
    E -->|Verified Critical or Low Confidence| G[6. Human Escalation Handoff L1/L2/L3]
    F --> H[7. Final Report JSON + PDF Export]
    G --> H
```

## Key Features

### Log Summarization & Criticality Verification
- **Multi-Format Log Parser**: Parses ISO-timestamped logs, syslog entries, JSON log lines, prefixed levels (`[ERROR]`, `CRITICAL:`), and unstructured text.
- **False-Positive Guard**: Filters benign/negated health-check statements (such as `0 critical errors`, `error handler initialized`, or deprecation notices) and detects **self-recovered transient errors** (an isolated error followed by `retry succeeded` / `connection restored` / `200 OK`).
- **Critical vs. Non-Critical Verification**: Evaluates 5 auditable checks — host-fatal signatures (`OOM killer`, `kernel panic`, `data corruption`, `disk full`, `expired TLS`), sustained unrecovered error storms (`>= 3` recurring faults or high error density), benign noise filtering, transient self-recovery, and ticket-to-log corroboration — outputting a clear verdict (`Critical`, `Non-Critical`, or `No Active Fault (Nominal)`) and a `0–100` severity score.
- **Direct Log-Grounded Summaries**: Groups recurring failures into deduplicated clusters, extracts affected components and time windows, and summarizes findings strictly from the observed telemetry.

### Dual Execution Engines
- **Cloud AI Engine (`@google/genai`)**: Uses low-latency classification paired with high-thinking Root Cause Analysis and remediation synthesis grounded in the verified log summary.
- **Local Deterministic ML/KB Engine**: Runs completely offline without external API keys using TF-IDF/keyword classification, cosine similarity retrieval over historical incidents, and deterministic log-grounded RCA and escalation routing.

### Reporting & Exports
- **Client-Side PDF Generation (`jsPDF`)**: Direct multi-page A4 PDF downloads containing ticket metadata, criticality verdict, log-derived summary, filtered false positives, historical matches, root cause, and either resolution steps or escalation handoff details.
- **JSON Export & Session History**: Save reports locally, filter past incidents by status/category, and export the entire 10-phase Python project as a single `.zip` archive from the built-in codebase explorer.

## Project Structure

```text
.
├── src/
│   ├── components/             # Overview, Submit Ticket, Upload Logs, Run Analysis, Report, History, Datasets, Codebase Explorer
│   ├── data/                   # Historical incident KB, sample presets, Phase 1 datasets, Phase 2 benchmarks
│   ├── types/                  # Shared TypeScript interfaces for incidents, criticality checks, and reports
│   └── utils/                  # Log parser, criticality verifier, local pipeline, PDF builder, and unit tests
├── server.ts                   # Express + Vite full-stack server (/api/classify, /api/analyze-incident, /api/repo/*)
├── AI-Incident-Resolution/     # Complete 10-phase Python ML, FAISS RAG, LangGraph, Streamlit, Docker, and pytest codebase
├── .github/                    # GitHub Actions CI workflow, PR template, and issue templates
├── .env.example                # Environment variable template
├── CONTRIBUTING.md             # Contribution and testing guidelines
└── LICENSE                     # MIT License
```

## Quick Start (Web Console)

### Prerequisites
- **Node.js 20+** and **npm**
- *(Optional)* A `GEMINI_API_KEY` for the Cloud AI engine (the **Local Deterministic ML/KB** engine works out of the box with no API key)

### Installation & Local Development

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/<your-repo-name>.git
cd <your-repo-name>

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
# Optional: add your GEMINI_API_KEY in .env for the Cloud AI engine

# 4. Start the full-stack development server on http://localhost:3000
npm run dev
```

### Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Express + Vite dev server on port `3000` |
| `npm run build` | Build production client bundle to `dist/` |
| `npm start` | Start the production server (`node server.ts`) |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run unit tests for the incident engine and PDF generator |

## Quick Start (10-Phase Python MLOps Stack)

See [`AI-Incident-Resolution/README.md`](./AI-Incident-Resolution/README.md) for the full Python setup, dataset links, ML training commands, FAISS indexing, LangSmith tracing, Prometheus/Grafana dashboards, and Docker Compose deployment.

```bash
cd AI-Incident-Resolution
chmod +x setup_env.sh run_pipeline.sh
./setup_env.sh
pytest tests/ -v
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Health check and Cloud AI configuration status |
| `POST` | `/api/classify` | Low-latency IT ticket category classification |
| `POST` | `/api/analyze-incident` | Full 7-node pipeline (`engine: "gemini" \| "local"`) returning a structured `FinalReport` |
| `GET` | `/api/repo/files` | Lists source files in `AI-Incident-Resolution/` |
| `GET` | `/api/repo/file?path=...` | Reads a specific file from `AI-Incident-Resolution/` |
| `GET` | `/api/repo/download-zip` | Downloads the complete 10-phase Python project as a `.zip` archive |

## Environment Variables

Copy `.env.example` to `.env` and set values as needed (never commit `.env`):

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
```

## Contributing

Contributions, bug reports, and feature proposals are welcome. Please read [`CONTRIBUTING.md`](./CONTRIBUTING.md) before opening a pull request.

## License

This project is licensed under the [MIT License](./LICENSE).
