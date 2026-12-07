#!/usr/bin/env bash
set -euo pipefail

echo "[1/6] Creating project directory structure..."
mkdir -p \
  data \
  models \
  vectorstore/faiss_index \
  classification \
  knowledge_base \
  agents \
  workflows \
  frontend/pages \
  frontend/components \
  utils \
  observability \
  monitoring/grafana \
  deployment/nginx \
  tests
echo "SUCCESS: All required directories created."

echo "[2/6] Creating Python virtual environment (.venv)..."
python3 -m venv .venv
# shellcheck disable=SC1091
source .venv/bin/activate
python -m pip install --upgrade pip
echo "SUCCESS: Virtual environment initialized and activated."

echo "[3/6] Installing pinned dependencies from requirements.txt..."
pip install -r requirements.txt
echo "SUCCESS: All Python dependencies installed."

echo "[4/6] Downloading required NLTK corpora..."
python -c "import nltk; [nltk.download(pkg, quiet=False) for pkg in ('punkt', 'stopwords', 'wordnet', 'averaged_perceptron_tagger')]"
echo "SUCCESS: NLTK data downloaded (punkt, stopwords, wordnet, averaged_perceptron_tagger)."

echo "[5/6] Downloading spaCy English language model (en_core_web_sm)..."
python -m spacy download en_core_web_sm
echo "SUCCESS: spaCy en_core_web_sm model installed."

echo "[6/6] Preparing environment configuration..."
if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "SUCCESS: Created .env from .env.example (update keys before production use)."
else
  echo "SUCCESS: .env already present."
fi

echo ""
echo "Environment setup complete. Run: streamlit run frontend/app.py"
