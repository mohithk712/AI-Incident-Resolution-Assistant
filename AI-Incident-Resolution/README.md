# AI Incident Resolution Assistant

![Python 3.11](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![LangChain](https://img.shields.io/badge/LangChain-0.3.7-1C3C3C)
![LangGraph](https://img.shields.io/badge/LangGraph-0.2.48-0F172A)
![Streamlit](https://img.shields.io/badge/Streamlit-1.40.1-FF4B4B?logo=streamlit&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![License MIT](https://img.shields.io/badge/License-MIT-10B981)

## Project Overview

The **AI Incident Resolution Assistant** is a production-grade, end-to-end MLOps and Agentic AI platform that automates IT ticket triage, real-time system log diagnostics, semantic historical incident retrieval (RAG), calibrated root cause analysis (RCA), step-by-step remediation planning, and threshold-governed human escalation.

### Key Capabilities
- **ML Ticket Classification**: Compares XGBoost, Random Forest, and LightGBM using 5-fold cross-validation and GridSearchCV, persisting the highest F1-score classifier.
- **Local Semantic Knowledge Base (RAG)**: Embeds historical incidents with free local `sentence-transformers/all-MiniLM-L6-v2` into FAISS and exposes both top-5 retrieval and a HuggingFace `RetrievalQA` chain.
- **Parallel Multi-Agent LangGraph Pipeline**: Runs FAISS retrieval and Log Analysis concurrently before synthesizing RCA and routing conditionally (`confidence >= 0.80` vs `< 0.80` / critical issue).
- **Production Observability & Deployment**: Full LangSmith run tracing, 7 Prometheus metrics, an 8-panel Grafana dashboard, Nginx reverse proxy, Docker Compose stack, and pytest suite.

## Architecture Diagram

```mermaid
graph TD
    START([START]) --> classify_ticket[classify_ticket\nML Classifier]
    classify_ticket --> retrieve_incidents[retrieve_incidents\nFAISS RAG Search]
    classify_ticket --> analyze_logs[analyze_logs\nLog Analysis Agent]
    retrieve_incidents --> generate_rca[generate_rca\nRoot Cause Analysis Agent]
    analyze_logs --> generate_rca
    generate_rca -->|confidence >= 0.80 & no CRITICAL| solution_agent[solution_agent\nSolution Recommendation Agent]
    generate_rca -->|confidence < 0.80 or CRITICAL| escalation_agent[escalation_agent\nEscalation Agent]
    solution_agent --> generate_final_report[generate_final_report\nIncident Report Builder]
    escalation_agent --> generate_final_report
    generate_final_report --> END([END])
```

## Tech Stack

| Component | Technology |
|-----------|-----------|
| ML Classification | XGBoost, RandomForest, LightGBM |
| Embeddings | `sentence-transformers/all-MiniLM-L6-v2` |
| Vector Store | FAISS (`faiss-cpu`) |
| Orchestration | LangGraph (`StateGraph`) |
| LLM Framework | LangChain + `PydanticOutputParser` |
| LLM | Mistral-7B-Instruct / `google/flan-t5-base` (HuggingFace) |
| Frontend | Streamlit (6-page dark console) |
| Observability | LangSmith (`@traceable`) |
| Monitoring | Prometheus + Grafana |
| Deployment | Docker + Docker Compose + Nginx |

## Project Structure

```text
AI-Incident-Resolution/
├── data/
│   ├── tickets.csv                   # Labeled IT support tickets for ML training
│   ├── incidents.csv                 # Historical incidents for FAISS knowledge base
│   └── sample_logs.txt               # Structured sample system logs
├── models/                           # Serialized classifier, vectorizer, metrics
├── vectorstore/faiss_index/          # Persisted FAISS index.faiss & index.pkl
├── classification/
│   ├── preprocess.py                 # Cleaning, lemmatization, TF-IDF & embeddings
│   ├── train.py                      # 5-fold CV, GridSearchCV, model selection
│   ├── evaluate.py                   # Metrics, confusion matrix, comparison table
│   └── predict.py                    # Real-time category & confidence inference
├── knowledge_base/
│   ├── build_kb.py                   # MiniLM embeddings + FAISS persistence
│   ├── retriever.py                  # Top-5 similarity search + RetrievalQA chain
│   └── kb_utils.py                   # Index validation, incremental updates, formatting
├── agents/
│   ├── log_agent.py                  # Log severity ranking, recurring errors, LangChain Tool
│   ├── rca_agent.py                  # Weighted RCA + PydanticOutputParser + Tool
│   ├── solution_agent.py             # Two-step historical + LLM resolution + Tool
│   └── escalation_agent.py           # 4-trigger escalation, L1/L2/L3 routing + Tool
├── utils/
│   ├── log_parser.py                 # Structured & unstructured log parser
│   ├── log_utils.py                  # File loading, validation, JSON export
│   ├── rca_utils.py                  # 0.40/0.30/0.30 confidence & evidence builder
│   ├── solution_utils.py             # Best match extraction, step formatting, provenance
│   └── escalation_utils.py           # L1/L2/L3 router, priority, artifacts, actions
├── workflows/
│   ├── incident_graph.py             # 7-node parallel + conditional LangGraph workflow
│   └── incident_graph.mmd            # Mermaid architecture source
├── frontend/
│   ├── app.py                        # Home dashboard & KPIs
│   ├── pages/                        # Submit Ticket, Upload Logs, Run Analysis, Report, History
│   └── components/                   # Shared sidebar, metric cards, report cards
├── observability/
│   ├── langsmith_config.py           # LangSmith tracing initialization
│   └── tracer.py                     # @traceable wrapper + Prometheus hook
├── monitoring/
│   ├── metrics.py                    # 7 Prometheus counters/histograms on :8001
│   ├── prometheus.yml                # Prometheus 15s scrape configuration
│   └── grafana/dashboard.json        # 8-panel Grafana MLOps dashboard
├── deployment/
│   ├── Dockerfile                    # Python 3.11-slim container with healthcheck
│   ├── docker-compose.yml            # App + Prometheus + Grafana + Nginx stack
│   ├── nginx/nginx.conf              # Reverse proxy with WebSockets & 50MB upload limit
│   └── .env.example                  # Deployment environment template
├── tests/                            # 6 pytest unit & integration suites
├── datasets_guide.md                 # Curated public datasets across all 4 domains
├── project_checklist.md              # 10-phase completion & validation checklist
├── requirements.txt                  # Consolidated pinned dependencies
├── setup_env.sh                      # One-command virtualenv + NLTK/spaCy setup
└── run_pipeline.sh                   # Validate, train, index, test, and launch
```

## Setup Instructions

```bash
# Step 1: Clone the repository
git clone https://github.com/your-org/AI-Incident-Resolution.git
cd AI-Incident-Resolution

# Step 2 & 3: Create virtual environment & install pinned dependencies + NLP models
chmod +x setup_env.sh run_pipeline.sh
./setup_env.sh

# Step 4: Configure environment variables
cp .env.example .env
# Edit .env to insert your LANGCHAIN_API_KEY and optional HUGGINGFACE_TOKEN

# Step 5: Build the FAISS knowledge base
python -m knowledge_base.build_kb

# Step 6: Train & compare ML ticket classifiers
python -m classification.train

# Step 7: Launch full stack with Docker Compose
docker compose -f deployment/docker-compose.yml up --build -d

# Step 8: Access the application
# Streamlit UI (via Nginx): http://localhost
# Prometheus UI:            http://localhost:9090
# Grafana Dashboard:        http://localhost:3000
```

## Running Locally Without Docker

```bash
source .venv/bin/activate

# Start Prometheus metrics exporter on port 8001
python -m monitoring.metrics &

# Launch Streamlit frontend on port 8501
streamlit run frontend/app.py --server.port=8501
```

Or run the entire automated pipeline in one command:
```bash
./run_pipeline.sh
```

## Running Tests

```bash
pytest tests/test_classification.py -v
pytest tests/test_log_agent.py -v
pytest tests/test_rca_agent.py -v
pytest tests/test_solution_agent.py -v
pytest tests/test_escalation_agent.py -v
pytest tests/test_incident_graph.py -v

# Run full suite with coverage
pytest tests/ --cov=. --cov-report=term-missing
```

## LangSmith Setup

1. Create a free account at [smith.langchain.com](https://smith.langchain.com) and generate an API key under **Settings → API Keys**.
2. Set `LANGCHAIN_TRACING_V2=true`, `LANGCHAIN_API_KEY=<your-key>`, and `LANGCHAIN_PROJECT=ai-incident-resolution` in `.env`.
3. Every `traced_run_incident_graph()` call automatically traces all 7 LangGraph nodes, LLM prompts, token usage, latency per node, and ticket metadata.

## Monitoring Setup

- **Prometheus Metrics**: Exposed at `http://localhost:8001/metrics` and scraped every 15s.
- **Grafana Dashboard**: Open `http://localhost:3000` (default credentials `admin` / `admin123` from `.env`).
- **Key Panels**: Incident Volume Over Time, Confidence Score Distribution, Average Processing Time, Escalation Rate, Escalation Breakdown by Level, FAISS Query Latency, Total Log Errors Detected, and Auto-Resolution Rate.

## API Reference

### `run_incident_graph(ticket: str, logs: str) -> dict`
- **Inputs**: `ticket` (raw IT support ticket string), `logs` (raw multi-line log string or path to `.txt`/`.log` file).
- **Output**: Structured `final_report` dictionary containing `report_id`, `timestamp`, `category`, `classification_confidence`, `log_summary`, `similar_incidents_found`, `root_cause`, `rca_confidence`, `rca_confidence_label`, `evidence`, `solution`, `steps`, `preventive_measures`, `status`, `escalation_required`, `escalation_details`, and `execution_time_seconds`.

## Sample Output

```json
{
  "report_id": "RPT-8A4C1F2B",
  "timestamp": "2024-01-15T09:30:00Z",
  "ticket": "VPN not connecting after system update",
  "category": "Network",
  "classification_confidence": 0.91,
  "log_summary": {
    "total_errors": 2,
    "total_warnings": 1,
    "critical_issues": ["System out of memory: OOM killer activated"],
    "top_issue": "System out of memory: OOM killer activated"
  },
  "similar_incidents_found": 5,
  "root_cause": "VPN authentication service down due to crashed auth daemon",
  "rca_confidence": 0.87,
  "rca_confidence_label": "High",
  "status": "Escalated",
  "escalation_required": true,
  "escalation_details": {
    "escalation_level": "L3",
    "assigned_team": "Senior Engineering + Management",
    "priority": "Critical"
  },
  "execution_time_seconds": 0.42
}
```

## Resume Highlights

- Engineered an end-to-end **ML ticket classification pipeline** (XGBoost, Random Forest, LightGBM) with 5-fold CV, GridSearchCV tuning, and automated F1-score model selection.
- Built a fully local **RAG knowledge base** using `all-MiniLM-L6-v2` embeddings, FAISS vector search, and a LangChain `RetrievalQA` synthesizer.
- Architected a **7-node LangGraph multi-agent orchestrator** featuring parallel node execution (`retrieve_incidents` + `analyze_logs`) and confidence-gated conditional branching.
- Implemented **Agentic AI** with weighted confidence calibration, Pydantic v2 structured output validation, and automatic retry recovery.
- Integrated full **LLM Observability** via LangSmith (`@traceable`) and production telemetry via **Prometheus + Grafana** (8-panel dashboard).
- Containerized the 4-service production stack (**Docker Compose + Nginx** WebSocket reverse proxy) with comprehensive **pytest** unit and integration coverage.

## License

MIT License.
