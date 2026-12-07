import {
  Activity,
  Database,
  FileCode2,
  FileSpreadsheet,
  FileText,
  History,
  LayoutDashboard,
  Menu,
  Play,
  Plus,
  Ticket,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CodebaseExplorerPage } from './components/CodebaseExplorerPage';
import { DatasetsAndMLPage } from './components/DatasetsAndMLPage';
import { IncidentHistoryPage } from './components/IncidentHistoryPage';
import { OverviewPage } from './components/OverviewPage';
import { RunAnalysisPage } from './components/RunAnalysisPage';
import { SubmitTicketPage } from './components/SubmitTicketPage';
import { UploadLogsPage } from './components/UploadLogsPage';
import { ViewReportPage } from './components/ViewReportPage';
import { INITIAL_SEED_REPORTS } from './data/knowledgeBase';
import type { FinalReport, TicketDraft } from './types/incident';

type NavTabId =
  | 'overview'
  | 'submit'
  | 'logs'
  | 'run'
  | 'report'
  | 'history'
  | 'datasets'
  | 'codebase';

const NAV_ITEMS: Array<{ id: NavTabId; label: string; group: 'Workflow' | 'Engineering'; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview & Graph', group: 'Workflow', icon: LayoutDashboard },
  { id: 'submit', label: '1. Submit Ticket', group: 'Workflow', icon: Ticket },
  { id: 'logs', label: '2. Upload Logs', group: 'Workflow', icon: FileText },
  { id: 'run', label: '3. Run Analysis', group: 'Workflow', icon: Play },
  { id: 'report', label: '4. View Report', group: 'Workflow', icon: FileSpreadsheet },
  { id: 'history', label: '5. Incident History', group: 'Workflow', icon: History },
  { id: 'datasets', label: 'Datasets & ML', group: 'Engineering', icon: Database },
  { id: 'codebase', label: '10-Phase Codebase', group: 'Engineering', icon: FileCode2 },
];

const BREADCRUMBS: Record<NavTabId, string> = {
  overview: 'Overview & LangGraph Pipeline',
  submit: 'Workflow / Submit Ticket',
  logs: 'Workflow / Upload Logs',
  run: 'Workflow / Run Analysis',
  report: 'Workflow / Incident Report',
  history: 'Workflow / Incident History',
  datasets: 'Engineering / Datasets & ML Benchmarks',
  codebase: 'Engineering / 10-Phase Python Repository',
};

const STORAGE_KEY = 'ai_incident_resolution_history_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTabId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [currentTicket, setCurrentTicket] = useState<TicketDraft | null>(null);
  const [currentLogs, setCurrentLogs] = useState<string>('');
  const [history, setHistory] = useState<FinalReport[]>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed as FinalReport[];
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_SEED_REPORTS;
  });
  const [currentReport, setCurrentReport] = useState<FinalReport | null>(
    () => history[0] ?? null
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(0, 50)));
    } catch {
      // ignore quota issues
    }
  }, [history]);

  const handleNavigate = (tab: string) => {
    setActiveTab(tab as NavTabId);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0 });
  };

  const handleSaveTicket = (ticket: TicketDraft, matchingSampleLogs?: string) => {
    setCurrentTicket(ticket);
    if (matchingSampleLogs !== undefined) {
      setCurrentLogs(matchingSampleLogs);
    }
  };

  const handleReportGenerated = (report: FinalReport) => {
    setCurrentReport(report);
    setHistory((prev) => [report, ...prev]);
  };

  const handleOpenReport = (report: FinalReport) => {
    setCurrentReport(report);
    setActiveTab('report');
    setMobileNavOpen(false);
    window.scrollTo({ top: 0 });
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-[#1F2A40]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4 text-blue-400" />
          </div>
          <span className="font-display font-semibold text-sm tracking-tight text-slate-100 whitespace-nowrap">
            Incident Resolution AI
          </span>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Main navigation">
        {(['Workflow', 'Engineering'] as const).map((group) => (
          <div key={group}>
            <p className="px-3 mb-2 text-[11px] font-medium text-slate-500">{group}</p>
            <ul className="space-y-1">
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-[background-color,color,border-color,transform] duration-150 whitespace-nowrap border ${
                        isActive
                          ? 'bg-[#172033] border-[#24314A]/70 text-white'
                          : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-[#111827]/80'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 transition-colors duration-150 ${isActive ? 'text-blue-400' : 'text-slate-500'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Active Session Context */}
      <div className="p-4 border-t border-[#1F2A40] space-y-2 text-xs">
        <p className="font-medium text-slate-400">Active Session</p>
        {currentTicket ? (
          <p className="text-slate-200 truncate" title={currentTicket.description}>
            Ticket: {currentTicket.description}
          </p>
        ) : (
          <p className="text-slate-500">No active ticket drafted</p>
        )}
        {currentReport && (
          <p className="font-mono text-slate-400 truncate">
            Last: {currentReport.report_id} ·{' '}
            <span
              className={
                currentReport.status === 'Resolved' ? 'text-emerald-400' : 'text-red-400'
              }
            >
              {currentReport.status}
            </span>
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-[#0D1320] border-r border-[#1F2A40] sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-[#0D1320] border-r border-[#1F2A40] h-full shadow-2xl relative z-10 animate-drawer-in">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-3 p-2 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </div>
          <button
            type="button"
            aria-label="Close navigation backdrop"
            className="flex-1 bg-black/60 backdrop-blur-[1px] animate-fade-in"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Contextual Breadcrumb Left + 1 Primary Action Right */}
        <header className="h-14 px-4 sm:px-8 border-b border-[#1F2A40] bg-[#090D16]/95 backdrop-blur sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-400 hover:text-white rounded-md transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 key={activeTab} className="text-sm font-semibold text-slate-200 truncate animate-fade-in">
              {BREADCRUMBS[activeTab]}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => handleNavigate('submit')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white text-xs font-medium transition-[background-color,transform] duration-150 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Incident
          </button>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1280px] w-full mx-auto">
          <div key={activeTab} className="animate-view-enter">
            {activeTab === 'overview' && (
              <OverviewPage
                history={history}
                onNavigate={handleNavigate}
                onOpenReport={handleOpenReport}
              />
            )}
            {activeTab === 'submit' && (
              <SubmitTicketPage
                currentTicket={currentTicket}
                onSaveTicket={handleSaveTicket}
                onProceedToLogs={() => handleNavigate('logs')}
              />
            )}
            {activeTab === 'logs' && (
              <UploadLogsPage
                currentLogs={currentLogs}
                onUpdateLogs={setCurrentLogs}
                onProceedToAnalysis={() => handleNavigate('run')}
              />
            )}
            {activeTab === 'run' && (
              <RunAnalysisPage
                currentTicket={currentTicket}
                currentLogs={currentLogs}
                lastReport={currentReport}
                onReportGenerated={handleReportGenerated}
                onNavigate={handleNavigate}
              />
            )}
            {activeTab === 'report' && (
              <ViewReportPage report={currentReport} onNavigate={handleNavigate} />
            )}
            {activeTab === 'history' && (
              <IncidentHistoryPage
                history={history}
                onOpenReport={handleOpenReport}
                onNavigate={handleNavigate}
              />
            )}
            {activeTab === 'datasets' && <DatasetsAndMLPage />}
            {activeTab === 'codebase' && <CodebaseExplorerPage />}
          </div>
        </main>
      </div>
    </div>
  );
}
