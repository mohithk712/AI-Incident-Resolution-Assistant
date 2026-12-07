import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { EXAMPLE_TICKETS } from '../data/knowledgeBase';
import type { TicketDraft, TicketPriority } from '../types/incident';

interface SubmitTicketPageProps {
  currentTicket: TicketDraft | null;
  onSaveTicket: (ticket: TicketDraft, matchingSampleLogs?: string) => void;
  onProceedToLogs: () => void;
}

const CATEGORIES = [
  'Auto-Detect',
  'Network',
  'Database',
  'Authentication',
  'Hardware',
  'Email',
  'Application',
];

const PRIORITIES: TicketPriority[] = ['Low', 'Medium', 'High', 'Critical'];

export function SubmitTicketPage({
  currentTicket,
  onSaveTicket,
  onProceedToLogs,
}: SubmitTicketPageProps) {
  const [description, setDescription] = useState(currentTicket?.description ?? '');
  const [category, setCategory] = useState(currentTicket?.category ?? 'Auto-Detect');
  const [priority, setPriority] = useState<TicketPriority>(currentTicket?.priority ?? 'High');
  const [submitter, setSubmitter] = useState(currentTicket?.submitter ?? '');
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [pendingSampleLogs, setPendingSampleLogs] = useState<string | undefined>(undefined);

  const handleSelectExample = (example: (typeof EXAMPLE_TICKETS)[number]) => {
    setDescription(example.description);
    setCategory(example.category);
    setPriority(example.priority);
    setPendingSampleLogs(example.sampleLogs);
    setError('');
    setSavedNotice(false);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = description.trim();
    if (cleaned.length < 10) {
      setError('Ticket description must be at least 10 characters long.');
      setSavedNotice(false);
      return;
    }
    setError('');
    onSaveTicket(
      {
        description: cleaned,
        category,
        priority,
        submitter: submitter.trim() || 'Operations Engineer',
      },
      pendingSampleLogs
    );
    setSavedNotice(true);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-100">Submit Incident Ticket</h2>
        <p className="mt-1 text-sm text-slate-400">
          Describe the IT incident for ML classification, FAISS knowledge base retrieval, and multi-agent RCA.
        </p>
      </div>

      {/* Quick-fill Example Chips */}
      <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-5">
        <p className="text-xs font-medium text-slate-400 mb-3">Quick Example Tickets (fills ticket &amp; matching sample logs)</p>
        <div className="flex flex-wrap gap-2">
          {EXAMPLE_TICKETS.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => handleSelectExample(ex)}
              className="px-3.5 py-2 rounded-md text-xs font-medium bg-[#172033] hover:bg-[#1E2B44] text-slate-200 border border-[#24314A] transition-colors whitespace-nowrap"
            >
              {ex.label}
            </button>
          ))}
        </div>
      </div>

      {/* Submission Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-[#111827] border border-[#1F2A40] rounded-lg p-6 space-y-5"
        noValidate
      >
        <div>
          <label htmlFor="ticket-description" className="block text-sm font-medium text-slate-200 mb-2">
            Ticket Description <span className="text-red-400">*</span>
          </label>
          <textarea
            id="ticket-description"
            rows={4}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setPendingSampleLogs(undefined);
              if (error) setError('');
            }}
            placeholder="Describe observed symptoms, affected systems, and any recent deployments or updates (min 10 characters)..."
            className="w-full rounded-lg bg-[#090D16] border border-[#24314A] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
          />
          <div className="mt-1.5 flex items-center justify-between text-xs">
            {error ? (
              <span className="text-red-400" role="alert">
                {error}
              </span>
            ) : (
              <span className="text-slate-500">Minimum 10 characters required for ML classification</span>
            )}
            <span className="font-mono tabular-nums text-slate-500">{description.trim().length} chars</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="ticket-category" className="block text-sm font-medium text-slate-200 mb-2">
              Category Override
            </label>
            <select
              id="ticket-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg bg-[#090D16] border border-[#24314A] px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ticket-priority" className="block text-sm font-medium text-slate-200 mb-2">
              Priority
            </label>
            <select
              id="ticket-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as TicketPriority)}
              className="w-full rounded-lg bg-[#090D16] border border-[#24314A] px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ticket-submitter" className="block text-sm font-medium text-slate-200 mb-2">
              Submitter Name
            </label>
            <input
              id="ticket-submitter"
              type="text"
              value={submitter}
              onChange={(e) => setSubmitter(e.target.value)}
              placeholder="e.g., Alex Rivera"
              className="w-full rounded-lg bg-[#090D16] border border-[#24314A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            Save Incident Ticket
          </button>

          {currentTicket && (
            <button
              type="button"
              onClick={onProceedToLogs}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#172033] hover:bg-[#1E2B44] border border-[#24314A] text-slate-100 text-sm font-medium transition-colors whitespace-nowrap"
            >
              Proceed to Upload Logs
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>

      {/* Active Ticket Preview */}
      {currentTicket && (
        <div className="bg-[#111827] border border-[#1F2A40] rounded-lg p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 text-emerald-400 text-sm font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>{savedNotice ? 'Ticket saved to active session' : 'Active Session Ticket'}</span>
            </div>
            <span className="text-xs font-mono text-slate-400">
              {currentTicket.category} · Priority: {currentTicket.priority} · {currentTicket.submitter}
            </span>
          </div>
          <p className="text-sm text-slate-200">{currentTicket.description}</p>
        </div>
      )}
    </div>
  );
}
