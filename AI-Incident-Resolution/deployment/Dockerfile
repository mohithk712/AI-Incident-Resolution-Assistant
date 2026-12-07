FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Install minimal system dependencies for healthchecks and LightGBM/FAISS OpenMP support
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    wget \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements first for optimal Docker layer caching
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

# Download NLTK datasets required by classification/preprocess.py
RUN python -c "import nltk; [nltk.download(pkg, quiet=True) for pkg in ('punkt', 'stopwords', 'wordnet', 'averaged_perceptron_tagger')]"

# Copy complete application source
COPY . /app

EXPOSE 8501 8001

HEALTHCHECK --interval=30s --timeout=10s --start-period=25s --retries=3 \
    CMD curl -f http://localhost:8501/_stcore/health || exit 1

CMD ["streamlit", "run", "frontend/app.py", "--server.port=8501", "--server.address=0.0.0.0"]
