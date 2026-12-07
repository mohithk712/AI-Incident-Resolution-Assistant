# Contributing to AI Incident Resolution Assistant

Thank you for contributing. Follow the workflow below to keep the codebase clean and reliable.

## Getting Started

1. Fork the repository and create a feature branch from `main`:
   ```bash
   git checkout -b feat/short-description
   ```
2. Install Node dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` (optional; the local deterministic engine works without API keys).

## Verification Before Opening a Pull Request

Run the full check suite locally before pushing:

```bash
# TypeScript type check
npm run lint

# Unit tests (log parser, criticality verifier, local pipeline, PDF report)
npm test

# Production build check
npm run build
```

If you modify files inside `AI-Incident-Resolution/`, also run the Python checks:

```bash
cd AI-Incident-Resolution
python -m py_compile $(find . -name '*.py')
pytest tests/ -v
```

## Code & Commit Guidelines

- Keep logic pure and unit-tested inside `src/utils/` so verification stays fast and deterministic.
- Never commit `.env` files, API keys, build artifacts (`dist/`), or Python caches (`__pycache__/`).
- Use clear, focused commit messages (e.g., `fix: filter zero-error health check false positives`).
- Reference related issues in your pull request description and include screenshots for UI changes.
