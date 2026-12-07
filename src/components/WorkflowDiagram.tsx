import type { NodeExecutionTrace } from '../types/incident';

interface WorkflowDiagramProps {
  traces?: NodeExecutionTrace[];
  activeStepIndex?: number;
}

function clipText(text: string, max = 20): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function WorkflowDiagram({ traces = [], activeStepIndex = -1 }: WorkflowDiagramProps) {
  const traceMap = new Map(traces.map((t) => [t.node, t]));

  const getNodeStyle = (nodeId: string, stepIndex: number) => {
    const trace = traceMap.get(nodeId);
    if (trace?.status === 'completed') {
      if (nodeId === 'escalation_agent') {
        return { fill: '#2A1215', stroke: '#EF4444', text: '#FCA5A5', sub: '#F87171' };
      }
      if (nodeId === 'solution_agent') {
        return { fill: '#0D261C', stroke: '#10B981', text: '#A7F3D0', sub: '#34D399' };
      }
      return { fill: '#111E36', stroke: '#3B82F6', text: '#EFF6FF', sub: '#93C5FD' };
    }
    if (activeStepIndex >= 0 && stepIndex === activeStepIndex) {
      return { fill: '#172554', stroke: '#60A5FA', text: '#FFFFFF', sub: '#BFDBFE' };
    }
    return { fill: '#111827', stroke: '#24314A', text: '#E2E8F0', sub: '#94A3B8' };
  };

  const classifyStyle = getNodeStyle('classify_ticket', 0);
  const retrieveStyle = getNodeStyle('retrieve_incidents', 1);
  const logStyle = getNodeStyle('analyze_logs', 2);
  const rcaStyle = getNodeStyle('generate_rca', 3);
  const solStyle = getNodeStyle('solution_agent', 4);
  const escStyle = getNodeStyle('escalation_agent', 4);
  const reportStyle = getNodeStyle('generate_final_report', 5);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox="0 0 940 395"
        className="w-full min-w-[640px] h-auto"
        role="img"
        aria-label="LangGraph 7-node parallel and conditional incident resolution workflow diagram"
      >
        <defs>
          <marker id="arrow-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
          </marker>
          <marker id="arrow-green" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#10B981" />
          </marker>
          <marker id="arrow-red" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#EF4444" />
          </marker>
        </defs>

        {/* Edges */}
        <line x1="88" y1="198" x2="130" y2="198" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-muted)" />

        {/* Parallel fan-out */}
        <path d="M 284 180 C 310 180, 310 110, 340 110" fill="none" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-muted)" />
        <path d="M 284 216 C 310 216, 310 284, 340 284" fill="none" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-muted)" />

        {/* Parallel fan-in */}
        <path d="M 498 110 C 524 110, 524 180, 550 180" fill="none" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-muted)" />
        <path d="M 498 284 C 524 284, 524 216, 550 216" fill="none" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-muted)" />

        {/* Conditional branch */}
        <path d="M 708 180 C 736 180, 736 110, 766 110" fill="none" stroke="#10B981" strokeWidth="1.5" markerEnd="url(#arrow-green)" />
        <path d="M 708 216 C 736 216, 736 284, 766 284" fill="none" stroke="#EF4444" strokeWidth="1.5" markerEnd="url(#arrow-red)" />

        {/* Merge to Final Report */}
        <path d="M 845 144 L 845 174" fill="none" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-muted)" />
        <path d="M 845 250 L 845 220" fill="none" stroke="#475569" strokeWidth="1.5" markerEnd="url(#arrow-muted)" />

        {/* Parallel dashed zone */}
        <rect
          x="328"
          y="56"
          width="182"
          height="282"
          rx="10"
          fill="none"
          stroke="#1E293B"
          strokeDasharray="4 4"
          strokeWidth="1.25"
        />
        <text x="419" y="42" textAnchor="middle" fill="#64748B" fontSize="11" fontFamily="JetBrains Mono, monospace">
          Parallel Execution
        </text>

        {/* Clean non-overlapping branch labels */}
        <text x="720" y="96" textAnchor="middle" fill="#10B981" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
          ≥ 0.80
        </text>
        <text x="708" y="314" textAnchor="middle" fill="#EF4444" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
          &lt; 0.80 / CRIT
        </text>

        {/* START */}
        <rect x="16" y="178" width="72" height="40" rx="20" fill="#172033" stroke="#334155" strokeWidth="1.5" />
        <text x="52" y="202" textAnchor="middle" fill="#E2E8F0" fontSize="11.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">
          START
        </text>

        {/* Node 1: classify_ticket */}
        <g>
          <rect x="132" y="162" width="152" height="72" rx="8" fill={classifyStyle.fill} stroke={classifyStyle.stroke} strokeWidth="1.5" />
          <text x="208" y="189" textAnchor="middle" fill={classifyStyle.text} fontSize="12" fontWeight="600">
            1. Classify Ticket
          </text>
          <text x="208" y="210" textAnchor="middle" fill={classifyStyle.sub} fontSize="10.5" fontFamily="JetBrains Mono, monospace">
            {clipText(traceMap.get('classify_ticket')?.detail ?? 'Fast Classifier')}
          </text>
        </g>

        {/* Node 2: retrieve_incidents */}
        <g>
          <rect x="342" y="76" width="156" height="68" rx="8" fill={retrieveStyle.fill} stroke={retrieveStyle.stroke} strokeWidth="1.5" />
          <text x="420" y="102" textAnchor="middle" fill={retrieveStyle.text} fontSize="12" fontWeight="600">
            2. Retrieve KB
          </text>
          <text x="420" y="122" textAnchor="middle" fill={retrieveStyle.sub} fontSize="10.5" fontFamily="JetBrains Mono, monospace">
            {clipText(traceMap.get('retrieve_incidents')?.detail ?? 'FAISS Top-5')}
          </text>
        </g>

        {/* Node 3: analyze_logs */}
        <g>
          <rect x="342" y="250" width="156" height="68" rx="8" fill={logStyle.fill} stroke={logStyle.stroke} strokeWidth="1.5" />
          <text x="420" y="276" textAnchor="middle" fill={logStyle.text} fontSize="12" fontWeight="600">
            3. Analyze Logs
          </text>
          <text x="420" y="296" textAnchor="middle" fill={logStyle.sub} fontSize="10.5" fontFamily="JetBrains Mono, monospace">
            {clipText(traceMap.get('analyze_logs')?.detail ?? 'Severity Ranker')}
          </text>
        </g>

        {/* Node 4: generate_rca */}
        <g>
          <rect x="552" y="162" width="156" height="72" rx="8" fill={rcaStyle.fill} stroke={rcaStyle.stroke} strokeWidth="1.5" />
          <text x="630" y="189" textAnchor="middle" fill={rcaStyle.text} fontSize="12" fontWeight="600">
            4. Generate RCA
          </text>
          <text x="630" y="210" textAnchor="middle" fill={rcaStyle.sub} fontSize="10.5" fontFamily="JetBrains Mono, monospace">
            {clipText(traceMap.get('generate_rca')?.detail ?? 'Deep Thinking RCA')}
          </text>
        </g>

        {/* Node 5: solution_agent */}
        <g>
          <rect x="768" y="76" width="154" height="68" rx="8" fill={solStyle.fill} stroke={solStyle.stroke} strokeWidth="1.5" />
          <text x="845" y="102" textAnchor="middle" fill={solStyle.text} fontSize="12" fontWeight="600">
            5. Solution Agent
          </text>
          <text x="845" y="122" textAnchor="middle" fill={solStyle.sub} fontSize="10.5" fontFamily="JetBrains Mono, monospace">
            {clipText(traceMap.get('solution_agent')?.detail ?? 'Auto-Resolve')}
          </text>
        </g>

        {/* Node 6: escalation_agent */}
        <g>
          <rect x="768" y="250" width="154" height="68" rx="8" fill={escStyle.fill} stroke={escStyle.stroke} strokeWidth="1.5" />
          <text x="845" y="276" textAnchor="middle" fill={escStyle.text} fontSize="12" fontWeight="600">
            6. Escalation Agent
          </text>
          <text x="845" y="296" textAnchor="middle" fill={escStyle.sub} fontSize="10.5" fontFamily="JetBrains Mono, monospace">
            {clipText(traceMap.get('escalation_agent')?.detail ?? 'L1 / L2 / L3')}
          </text>
        </g>

        {/* Node 7: generate_final_report */}
        <g>
          <rect x="768" y="176" width="154" height="42" rx="8" fill={reportStyle.fill} stroke={reportStyle.stroke} strokeWidth="1.5" />
          <text x="845" y="201" textAnchor="middle" fill={reportStyle.text} fontSize="11.5" fontWeight="600">
            7. Final Report → END
          </text>
        </g>
      </svg>
    </div>
  );
}
