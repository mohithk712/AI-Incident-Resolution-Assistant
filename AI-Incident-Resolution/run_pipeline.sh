#!/usr/bin/env bash
set -euo pipefail

log() {
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"
}

fail() {
  log "ERROR: $*" >&2
  exit 1
}

# Activate local virtual environment if present
if [ -f ".venv/bin/activate" ]; then
  # shellcheck disable=SC1091
  source .venv/bin/activate
fi

log "Step 1/6: Validating .env file..."
if [ ! -f ".env" ]; then
  fail ".env file not found! Copy .env.example to .env and configure your keys first."
fi
log "Step 1/6 PASSED: .env validated."

log "Step 2/6: Training ML Ticket Classifier (classification/train.py)..."
python -m classification.train || fail "ML classifier training failed."
log "Step 2/6 PASSED: Best ticket classifier saved to models/ticket_classifier.pkl."

log "Step 3/6: Building FAISS Knowledge Base (knowledge_base/build_kb.py)..."
python -m knowledge_base.build_kb || fail "FAISS knowledge base build failed."
log "Step 3/6 PASSED: FAISS index saved to vectorstore/faiss_index/."

log "Step 4/6: Running full unit & integration test suite (pytest tests/)..."
pytest tests/ -v || fail "Test suite failed. Fix failing tests before launching services."
log "Step 4/6 PASSED: All pytest tests green."

log "Step 5/6: Starting Prometheus metrics server in background (port ${PROMETHEUS_PORT:-8001})..."
python -m monitoring.metrics &
METRICS_PID=$!
trap 'kill "${METRICS_PID}" 2>/dev/null || true' EXIT
sleep 1
log "Step 5/6 PASSED: Prometheus exporter running (PID=${METRICS_PID})."

log "Step 6/6: Launching Streamlit AI Incident Resolution Assistant on port 8501..."
streamlit run frontend/app.py --server.port=8501 --server.address=0.0.0.0 || fail "Streamlit server exited unexpectedly."
