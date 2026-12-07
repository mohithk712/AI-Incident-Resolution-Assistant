import { jsPDF } from 'jspdf';
import type { FinalReport } from '../types/incident';

function sanitizeText(value: string): string {
  return value.replace(/[^\x20-\x7E\n]/g, (ch) => {
    if (ch === '·') return '|';
    if (ch === '—' || ch === '–') return '-';
    if (ch === '→') return '->';
    if (ch === '≥') return '>=';
    if (ch === '≤') return '<=';
    if (ch === '•') return '-';
    return ' ';
  });
}

export function buildIncidentReportPdfBytes(report: FinalReport): Uint8Array {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  const addSectionHeading = (title: string) => {
    ensureSpace(34);
    y += 8;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.75);
    doc.line(margin, y, pageWidth - margin, y);
    y += 18;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(sanitizeText(title), margin, y);
    y += 16;
  };

  const addKeyValue = (label: string, value: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    const labelText = `${sanitizeText(label)}: `;
    const labelWidth = doc.getTextWidth(labelText);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(sanitizeText(value || 'N/A'), maxWidth - labelWidth);
    ensureSpace(wrapped.length * 14 + 4);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text(labelText, margin, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    wrapped.forEach((line: string, idx: number) => {
      doc.text(line, idx === 0 ? margin + labelWidth : margin + 8, y);
      y += 14;
    });
  };

  const addParagraph = (text: string, indent = 0) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    const lines = doc.splitTextToSize(sanitizeText(text || 'N/A'), maxWidth - indent);
    ensureSpace(lines.length * 14 + 4);
    for (const line of lines) {
      doc.text(line, margin + indent, y);
      y += 14;
    }
    y += 2;
  };

  const addBulletList = (items: string[], numbered = false) => {
    items.forEach((item, idx) => {
      const prefix = numbered ? `${idx + 1}. ` : '- ';
      addParagraph(`${prefix}${item}`, 10);
    });
  };

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 84, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(248, 250, 252);
  doc.text('AI Incident Resolution Report', margin, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184);
  doc.text(
    sanitizeText(
      `Report ID: ${report.report_id}  |  Timestamp: ${report.timestamp}  |  Status: ${report.status}`
    ),
    margin,
    60
  );

  y = 104;

  // Section 1: Ticket Summary
  addSectionHeading('01. Ticket Summary');
  addKeyValue('Ticket Description', report.ticket);
  addKeyValue('Predicted Category', `${report.category} (${Math.round(report.classification_confidence * 100)}% ML confidence)`);
  addKeyValue('Priority', report.priority);
  addKeyValue('Submitter', report.submitter);
  addKeyValue('Execution Time', `${report.execution_time_seconds.toFixed(2)}s (${report.engine_used === 'gemini' ? 'Cloud AI' : 'Local ML/KB'})`);

  // Section 2: Log Summary & Criticality Verification
  addSectionHeading('02. Log Summary & Criticality Verification');
  if (report.log_summary.criticality) {
    addKeyValue(
      'Criticality Verdict',
      `${report.log_summary.criticality.verdict} (Severity ${report.log_summary.criticality.severity_score}/100)`
    );
  }
  if (report.log_summary.issue_summary) {
    addKeyValue('Log-Derived Summary', report.log_summary.issue_summary);
  }
  addKeyValue(
    'Severity Counts',
    `Active Errors: ${report.log_summary.total_errors} | Warnings: ${report.log_summary.total_warnings} | Verified Critical: ${report.log_summary.critical_issues.length}`
  );
  addKeyValue('Top Finding', report.log_summary.top_issue);
  if (
    report.log_summary.criticality &&
    report.log_summary.criticality.false_positive_filtered.length > 0
  ) {
    addParagraph('Filtered False Positives / Self-Recovered Signals:');
    addBulletList(report.log_summary.criticality.false_positive_filtered);
  }
  if (report.log_summary.errors.length > 0) {
    addParagraph('Extracted Log Errors:');
    addBulletList(report.log_summary.errors);
  }

  // Section 3: Similar Historical Incidents
  addSectionHeading(`03. Similar Historical Incidents (${report.similar_incidents_found})`);
  if (report.similar_incidents.length === 0) {
    addParagraph('No similar historical incidents matched above threshold in the knowledge base.');
  } else {
    report.similar_incidents.forEach((inc, idx) => {
      addParagraph(
        `${idx + 1}. [${inc.incident_id}] ${inc.incident_description} (Similarity: ${inc.similarity_score.toFixed(2)})`
      );
      addParagraph(`Root Cause: ${inc.root_cause}`, 14);
      addParagraph(`Resolution: ${inc.resolution}`, 14);
    });
  }

  // Section 4: Root Cause Analysis
  addSectionHeading('04. Root Cause Analysis');
  addKeyValue('Identified Root Cause', report.root_cause);
  addKeyValue('RCA Confidence', `${Math.round(report.rca_confidence * 100)}% (${report.rca_confidence_label})`);
  if (report.rca_reasoning) {
    addKeyValue('Analytical Reasoning', report.rca_reasoning);
  }
  if (report.evidence.length > 0) {
    addParagraph('Supporting Evidence:');
    addBulletList(report.evidence);
  }

  // Section 5: Resolution OR Escalation
  if (report.status === 'Resolved') {
    addSectionHeading('05. Automated Resolution Plan');
    if (report.solution_source) {
      addKeyValue('Resolution Source', report.solution_source);
    }
    addKeyValue('Solution Summary', report.solution);
    if (report.steps.length > 0) {
      addParagraph('Actionable Steps:');
      addBulletList(report.steps, true);
    }
    if (report.preventive_measures.length > 0) {
      addParagraph('Preventive Measures:');
      addBulletList(report.preventive_measures);
    }
  } else if (report.status === 'Escalated' && report.escalation_details) {
    const esc = report.escalation_details;
    addSectionHeading('05. Human Escalation Handoff');
    addKeyValue('Escalation Level', esc.escalation_level);
    addKeyValue('Assigned Team', esc.assigned_team);
    addKeyValue('Escalation Priority', esc.priority);
    addKeyValue('Escalation Reason', esc.escalation_reason);
    addKeyValue('Executive Summary', esc.escalation_summary);
    if (esc.recommended_actions.length > 0) {
      addParagraph('Recommended Immediate Actions:');
      addBulletList(esc.recommended_actions, true);
    }
  }

  const arrayBuffer = doc.output('arraybuffer');
  return new Uint8Array(arrayBuffer);
}

export function downloadIncidentReportPdf(report: FinalReport): void {
  const bytes = buildIncidentReportPdfBytes(report);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const blob = new Blob([buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${report.report_id}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
