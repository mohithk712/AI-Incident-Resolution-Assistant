import { Check, Copy, Download, FileCode2, FolderArchive, Loader2, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { RepoFileEntry } from '../types/incident';

export function CodebaseExplorerPage() {
  const [files, setFiles] = useState<RepoFileEntry[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedPath, setSelectedPath] = useState<string>('workflows/incident_graph.py');
  const [fileContent, setFileContent] = useState<string>('');
  const [fileLineCount, setFileLineCount] = useState<number>(0);
  const [loadingFile, setLoadingFile] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [phaseFilter, setPhaseFilter] = useState('All');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/repo/files')
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const list = (data.files ?? []) as RepoFileEntry[];
        setFiles(list);
        setLoadingList(false);
        if (list.length > 0 && !list.some((f) => f.path === selectedPath)) {
          setSelectedPath(list[0].path);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load repository index.');
        setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    let active = true;
    setLoadingFile(true);
    fetch(`/api/repo/file?path=${encodeURIComponent(selectedPath)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setFileContent(data.content ?? '');
        setFileLineCount(data.lineCount ?? 0);
        setLoadingFile(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load file content.');
        setLoadingFile(false);
      });
    return () => {
      active = false;
    };
  }, [selectedPath]);

  const phases = useMemo(
    () => ['All', ...Array.from(new Set(files.map((f) => f.phase)))],
    [files]
  );

  const filteredFiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return files.filter((f) => {
      if (phaseFilter !== 'All' && f.phase !== phaseFilter) return false;
      if (q && !`${f.path} ${f.phase}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [files, phaseFilter, searchTerm]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fileContent);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadSingleFile = () => {
    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = selectedPath.split('/').pop() || 'file.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold text-slate-100">
            Complete 10-Phase Python Repository ({files.length} Files)
          </h2>
          <p className="mt-1 text-sm text-slate-400 max-w-2xl">
            Browse every non-truncated Python module, Streamlit page, Prometheus/Grafana config, Docker stack, pytest suite, and automation script.
          </p>
        </div>

        <a
          href="/api/repo/download-zip"
          download="AI-Incident-Resolution.zip"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <FolderArchive className="w-4 h-4" />
          Download Full Project (.zip)
        </a>
      </div>

      {error && (
        <div className="bg-[#2A1215] border border-red-500/40 rounded-lg p-4 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Search & Phase Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Filter repository files"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search files (e.g., incident_graph.py, requirements.txt, Dockerfile)..."
            className="w-full rounded-lg bg-[#111827] border border-[#1F2A40] pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <select
          aria-label="Filter by project phase"
          value={phaseFilter}
          onChange={(e) => setPhaseFilter(e.target.value)}
          className="rounded-lg bg-[#111827] border border-[#1F2A40] px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
        >
          {phases.map((ph) => (
            <option key={ph} value={ph}>
              {ph}
            </option>
          ))}
        </select>
      </div>

      {/* Two-Column Split Explorer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* File Tree List */}
        <div className="lg:col-span-4 bg-[#111827] border border-[#1F2A40] rounded-lg overflow-hidden flex flex-col max-h-[680px]">
          <div className="px-4 py-3 border-b border-[#1F2A40] text-xs font-mono text-slate-400 flex items-center justify-between">
            <span>AI-Incident-Resolution/</span>
            <span className="tabular-nums">{filteredFiles.length} shown</span>
          </div>

          <div className="overflow-y-auto flex-1 divide-y divide-[#1F2A40]/60">
            {loadingList ? (
              <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading files...
              </div>
            ) : (
              filteredFiles.map((file) => {
                const isActive = file.path === selectedPath;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full text-left px-4 py-2.5 transition-colors flex items-start justify-between gap-2 ${
                      isActive ? 'bg-blue-600/20 text-white' : 'hover:bg-[#172033] text-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <FileCode2 className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-blue-400' : 'text-slate-500'}`} />
                        <span className="font-mono text-xs truncate">{file.path}</span>
                      </div>
                      <span className="block text-[11px] text-slate-500 mt-0.5 pl-5 truncate">
                        {file.phase}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                      {(file.sizeBytes / 1024).toFixed(1)}KB
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Code Content Viewer */}
        <div className="lg:col-span-8 bg-[#111827] border border-[#1F2A40] rounded-lg overflow-hidden flex flex-col max-h-[680px]">
          <div className="px-4 py-3 border-b border-[#1F2A40] flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs font-semibold text-slate-100 truncate">
                AI-Incident-Resolution/{selectedPath}
              </p>
              <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                {fileLineCount} lines · Complete source
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#172033] hover:bg-[#1E2B44] border border-[#24314A] text-xs text-slate-200 transition-colors whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
              <button
                type="button"
                onClick={handleDownloadSingleFile}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#172033] hover:bg-[#1E2B44] border border-[#24314A] text-xs text-slate-200 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download File
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto bg-[#090D16] p-4">
            {loadingFile ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                Reading {selectedPath}...
              </div>
            ) : (
              <pre className="font-mono text-xs leading-relaxed text-slate-200 whitespace-pre">
                {fileContent}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
