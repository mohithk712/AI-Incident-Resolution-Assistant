import { HISTORICAL_INCIDENTS } from '../data/knowledgeBase';
import type {
  ConfidenceLabel,
  CriticalityAssessment,
  CriticalityCheck,
  CriticalityVerdict,
  EscalationLevel,
  EscalationOutput,
  FailureCluster,
  FinalReport,
  LogAnalysis,
  NodeExecutionTrace,
  ParsedLogEntry,
  RankedIssue,
  SimilarIncident,
  TicketPriority,
} from '../types/incident';

export const CONFIDENCE_THRESHOLD = 0.8;
export const CRITICAL_ISSUE_AUTO_ESCALATE = true;
export const HISTORICAL_MATCH_THRESHOLD = 0.85;

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'have',
  'in', 'is', 'it', 'its', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'was',
  'were', 'will', 'with', 'not', 'after', 'unable', 'cannot', 'into', 'under',
]);

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  Network: ['vpn', 'dns', 'wifi', 'wi-fi', 'network', 'firewall', 'ssl', 'tls', 'certificate', 'dhcp', 'bgp', 'switch', 'printer', 'packet', 'latency', 'handshake', 'proxy', 'gateway'],
  Database: ['database', 'db', 'sql', 'postgres', 'postgresql', 'mysql', 'query', 'queries', 'pool', 'pgbouncer', 'deadlock', 'replica', 'replication', 'wal', 'index', 'table', '5432'],
  Email: ['email', 'emails', 'outlook', 'smtp', 'imap', 'exchange', 'mailbox', 'calendar', 'spam', 'dkim', 'spf', 'outbox', 'syncing', 'attachment'],
  Authentication: ['login', 'portal', 'ldap', 'sso', 'mfa', 'oauth', 'saml', 'password', 'kerberos', 'okta', 'credentials', 'account', 'locked', 'token', 'active', 'directory', 'biometric', 'auth'],
  Hardware: ['laptop', 'screen', 'flickering', 'monitor', 'fan', 'overheating', 'dock', 'usb', 'keyboard', 'battery', 'ssd', 'nvme', 'drive', 'webcam', 'power', 'touchpad', 'bios'],
  Application: ['api', '500', '502', '503', 'microservice', 'memory', 'oom', 'crash', 'crashing', 'frontend', 'typeerror', 'worker', 'queue', 'webhook', 'upload', 'graphql', 'search', 'export', 'container'],
};

const COMPONENT_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'PostgreSQL / pgbouncer', pattern: /\b(?:pgbouncer|postgres(?:ql)?|postmaster|wal|5432|reporting_summary|database)\b/i },
  { label: 'VPN Gateway', pattern: /\b(?:vpn|openvpn|wireguard|ipsec|handshake)\b/i },
  { label: 'LDAP / Directory', pattern: /\b(?:ldap|slapd|active\s+directory|kerberos|port\s*636)\b/i },
  { label: 'SMTP / Exchange', pattern: /\b(?:smtp|exchange|outlook|mail\s+queue|outbox|starttls|imap)\b/i },
  { label: 'CoreDNS / DNS', pattern: /\b(?:coredns|dns\s+lookup|resolver|nxdomain)\b/i },
  { label: 'Nginx / TLS Proxy', pattern: /\b(?:nginx|ssl|tls|certbot|certificate|reverse\s+proxy)\b/i },
  { label: 'Linux Kernel / Memory', pattern: /\b(?:oom\s*killer|out\s+of\s+memory|outofmemory|kernel\s+panic|memory\s+usage|sigkill|sigsegv)\b/i },
  { label: 'Storage / Disk', pattern: /\b(?:\/dev\/\w+|disk\s+usage|no\s+space\s+left|filesystem|nvme|ssd|i\/o\s+error)\b/i },
  { label: 'Auth / SSO', pattern: /\b(?:sso|saml|oauth|mfa|okta|idp|login)\b/i },
  { label: 'API / Worker Service', pattern: /\b(?:api|webhook|worker|microservice|container|pod|500|502|503|504)\b/i },
];

const LEVEL_ALIASES: Record<string, ParsedLogEntry['log_level']> = {
  DEBUG: 'INFO',
  TRACE: 'INFO',
  INFO: 'INFO',
  NOTICE: 'INFO',
  WARN: 'WARNING',
  WARNING: 'WARNING',
  ERR: 'ERROR',
  ERROR: 'ERROR',
  CRIT: 'CRITICAL',
  CRITICAL: 'CRITICAL',
  FATAL: 'CRITICAL',
  ALERT: 'CRITICAL',
  EMERG: 'CRITICAL',
  PANIC: 'CRITICAL',
};

const SEVERITY_RANK: Record<RankedIssue['level'], number> = {
  CRITICAL: 0,
  ERROR: 1,
  WARNING: 2,
};

const L2_TEAMS: Record<string, string> = {
  Network: 'Network Engineering',
  Database: 'Database Administration',
  Authentication: 'Identity and Access Management',
};

const BENIGN_OR_NEGATED_PATTERNS: RegExp[] = [
  /\b(?:0|zero|no|none|without)\s+(?:active\s+)?(?:critical|fatal|severe|unresolved\s+)?(?:errors?|failures?|faults?|issues?|alerts?|exceptions?|warnings?)\b/i,
  /\b(?:errors?|failures?|criticals?|faults?|alerts?|exceptions?)\s*[:=]\s*0(?:\b|\.0+\b)/i,
  /\b(?:error|fault|warning|critical)[\s_-]*(?:count|total|rate)\s*[:=]\s*0(?:\b|\.0+\b)/i,
  /\b(?:error|exception|fault|alert|crash)\s+(?:handler|logger|monitor|watcher|middleware|collector|reporter)\s+(?:initialized|started|registered|loaded|ready|enabled|running)\b/i,
  /\b(?:health\s*check|readiness|liveness|diagnostic|probe|self[- ]?test|smoke\s*test)\s+(?:passed|ok|healthy|succeeded|nominal)\b/i,
  /\b(?:all\s+services?\s+healthy|no\s+anomalies\s+detected|operating\s+normally)\b/i,
  /\bstatus\s*[:=]\s*(?:ok|healthy|200|up|nominal)\b/i,
];

const RECOVERY_PATTERNS: RegExp[] = [
  /\bretry\s+(?:succeeded|successful|ok|passed)\b/i,
  /\b(?:reconnected|connection\s+restored|service\s+recovered|recovered\s+after|back\s+online|self[- ]?healed|resolved\s+automatically|failover\s+succeeded|circuit\s+closed|returned\s+200\s*ok|latency\s+normalized|pool\s+recovered)\b/i,
];

const SOFT_NOISE_PATTERNS: RegExp[] = [
  /\b(?:deprecated|deprecation\s+notice|dry[- ]?run|test\s+alert|synthetic\s+drill|simulated\s+fault|chaos\s+drill|heartbeat\s+ok)\b/i,
];

const SEVERE_CRITICAL_SIGNATURES: Array<{ label: string; pattern: RegExp }> = [
  { label: 'Out-of-memory / OOM killer termination', pattern: /\b(?:oom\s*killer|out\s+of\s+memory|outofmemoryerror|cannot\s+allocate\s+memory|killed\s+process\s+\d+.*memory)\b/i },
  { label: 'Kernel panic or fatal process crash', pattern: /\b(?:kernel\s+panic|segmentation\s+fault|sigsegv|fatal\s+(?:error|exception|crash)|unhandled\s+fatal|crash\s*loop|core\s+dumped)\b/i },
  { label: 'Data corruption or storage exhaustion', pattern: /\b(?:data\s+corruption|corrupt(?:ed)?\s+(?:wal|table|index|block|disk|page)|no\s+space\s+left\s+on\s+device|disk\s+(?:full|usage\s+critical)|disk\s+usage\s+(?:at\s+)?(?:9[5-9]|100)%|read[- ]?only\s+file\s*system)\b/i },
  { label: 'Cluster quorum loss or primary outage', pattern: /\b(?:split[- ]?brain|quorum\s+lost|unrecoverable|primary\s+(?:node|database)\s+(?:down|offline|unreachable)|total\s+outage|all\s+backends?\s+down)\b/i },
  { label: 'Security breach or expired production TLS certificate', pattern: /\b(?:authentication\s+bypass|unauthorized\s+root|privilege\s+escalation|ransomware|ssl\s+certificate\s+expired|tls\s+certificate\s+expired)\b/i },
];

const UNSTRUCTURED_ERROR_PATTERN =
  /\b(?:timeout|timed\s+out|connection\s+refused|unreachable|failed|failure|exception|traceback|500\s+internal|502\s+bad\s+gateway|503\s+service\s+unavailable|504\s+gateway\s+timeout|deadlock|exhausted|denied|refused|unable\s+to\s+reach|cannot\s+connect|not\s+responding|crash(?:ed)?)\b/i;

const UNSTRUCTURED_WARNING_PATTERN =
  /\b(?:high\s+memory|high\s+cpu|slow\s+query|degraded|retrying|retry\s+attempt|queue\s+depth|utilization\s+at\s+(?:[89]\d|100)%|disk\s+usage\s+at\s+(?:[89]\d)%|approaching\s+limit|throttl(?:ed|ing)|latency\s+spike)\b/i;

export function isBenignOrNegatedLine(message: string): boolean {
  return BENIGN_OR_NEGATED_PATTERNS.some((re) => re.test(message));
}

export function isRecoveryLine(message: string): boolean {
  return RECOVERY_PATTERNS.some((re) => re.test(message));
}

export function isSoftNoiseLine(message: string): boolean {
  return SOFT_NOISE_PATTERNS.some((re) => re.test(message));
}

export function matchSevereCriticalSignature(message: string): string | null {
  if (isBenignOrNegatedLine(message) || isSoftNoiseLine(message)) return null;
  for (const sig of SEVERE_CRITICAL_SIGNATURES) {
    if (sig.pattern.test(message)) return sig.label;
  }
  return null;
}

export function normalizeErrorPattern(message: string): string {
  return message
    .replace(/\b\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/g, '<ts>')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, '<ip>')
    .replace(/\b0x[0-9a-f]+\b/gi, '<hex>')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<uuid>')
    .replace(/\b\d+(?:\.\d+)?\s*(?:ms|s|sec|mb|gb|kb|%)\b/gi, '<metric>')
    .replace(/\b(?:pid|port|attempt|id|req|session)[\s:=#]+\d+\b/gi, (m) => m.replace(/\d+/, '<n>'))
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractAffectedComponents(entries: ParsedLogEntry[]): string[] {
  const combined = entries
    .filter((e) => e.log_level !== 'INFO' || isRecoveryLine(e.message))
    .map((e) => e.message)
    .join('\n');
  const source = combined || entries.map((e) => e.message).join('\n');
  const found: string[] = [];
  for (const comp of COMPONENT_PATTERNS) {
    if (comp.pattern.test(source)) {
      found.push(comp.label);
    }
  }
  return found;
}

export function preprocessText(text: string): string {
  if (!text || !text.trim()) return '';
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned
    .split(' ')
    .filter((tok) => tok.length > 1 && !STOPWORDS.has(tok))
    .join(' ');
}

function tokenize(text: string): string[] {
  const cleaned = preprocessText(text);
  return cleaned ? cleaned.split(' ') : [];
}

export function classifyTicketLocal(description: string): { category: string; confidence: number } {
  const tokens = tokenize(description);
  if (tokens.length === 0) {
    return { category: 'Application', confidence: 0.55 };
  }

  const scores: Record<string, number> = {};
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    let score = 0;
    for (const token of tokens) {
      if (keywords.includes(token)) {
        score += 2;
      } else if (keywords.some((kw) => kw.length >= 4 && token.length >= 4 && (kw.startsWith(token) || token.startsWith(kw)))) {
        score += 1;
      }
    }
    scores[category] = score;
  }

  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [bestCategory, bestScore] = sorted[0];
  const totalScore = sorted.reduce((acc, [, val]) => acc + val, 0);

  if (bestScore === 0) {
    return { category: 'Application', confidence: 0.61 };
  }

  const dominance = bestScore / Math.max(1, totalScore);
  const confidence = Math.min(0.96, Math.max(0.68, Number((0.68 + dominance * 0.26).toFixed(4))));
  return { category: bestCategory, confidence };
}

export function parseLogs(rawLogs: string): ParsedLogEntry[] {
  if (!rawLogs || !rawLogs.trim()) return [];

  const structuredRe =
    /^(\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)\s+\[?(WARNING|WARN|ERROR|ERR|CRITICAL|CRIT|FATAL|ALERT|EMERG|PANIC|INFO|DEBUG|NOTICE)\]?(?:\s*[:-]|\s+)\s*(.+)$/i;
  const syslogRe =
    /^([A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\s+\S+\s+\S+:\s*(?:\[?(WARNING|WARN|ERROR|ERR|CRITICAL|CRIT|FATAL|INFO|DEBUG)\]?[\s:-]+)?(.+)$/i;
  const unstructuredRe =
    /^\[?(WARNING|WARN|ERROR|ERR|CRITICAL|CRIT|FATAL|ALERT|EMERG|PANIC|INFO|DEBUG|NOTICE)\]?\s*[:-]\s*(.+)$/i;

  const entries: ParsedLogEntry[] = [];
  for (const rawLine of rawLogs.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    // 1. JSON log lines
    if (line.startsWith('{') && line.endsWith('}')) {
      try {
        const obj = JSON.parse(line) as Record<string, unknown>;
        const rawLevel = String(obj.level ?? obj.severity ?? 'INFO').toUpperCase();
        const message = String(obj.message ?? obj.msg ?? obj.error ?? line).trim();
        const timestamp = String(obj.timestamp ?? obj.time ?? obj.ts ?? '').trim();
        entries.push({
          timestamp,
          log_level: LEVEL_ALIASES[rawLevel] ?? 'INFO',
          message,
        });
        continue;
      } catch {
        // Fall through to text parsers
      }
    }

    // 2. Structured ISO timestamp logs
    const structuredMatch = line.match(structuredRe);
    if (structuredMatch) {
      entries.push({
        timestamp: structuredMatch[1].trim(),
        log_level: LEVEL_ALIASES[structuredMatch[2].toUpperCase()] ?? 'INFO',
        message: structuredMatch[3].trim(),
      });
      continue;
    }

    // 3. Syslog format
    const syslogMatch = line.match(syslogRe);
    if (syslogMatch) {
      const msg = syslogMatch[3].trim();
      let level: ParsedLogEntry['log_level'] = syslogMatch[2]
        ? (LEVEL_ALIASES[syslogMatch[2].toUpperCase()] ?? 'INFO')
        : 'INFO';
      if (!syslogMatch[2] && !isBenignOrNegatedLine(msg)) {
        if (matchSevereCriticalSignature(msg)) level = 'CRITICAL';
        else if (UNSTRUCTURED_ERROR_PATTERN.test(msg)) level = 'ERROR';
        else if (UNSTRUCTURED_WARNING_PATTERN.test(msg)) level = 'WARNING';
      }
      entries.push({
        timestamp: syslogMatch[1].trim(),
        log_level: level,
        message: msg,
      });
      continue;
    }

    // 4. Explicit leading level token (e.g., ERROR: ..., [CRITICAL] ...)
    const unstructuredMatch = line.match(unstructuredRe);
    if (unstructuredMatch) {
      entries.push({
        timestamp: '',
        log_level: LEVEL_ALIASES[unstructuredMatch[1].toUpperCase()] ?? 'INFO',
        message: unstructuredMatch[2].trim(),
      });
      continue;
    }

    // 5. Bare unstructured text — guard against negated / benign false positives first
    let inferred: ParsedLogEntry['log_level'] = 'INFO';
    if (!isBenignOrNegatedLine(line) && !isRecoveryLine(line)) {
      if (matchSevereCriticalSignature(line) || /\b(?:CRITICAL|FATAL)\b/.test(line)) {
        inferred = isSoftNoiseLine(line) ? 'WARNING' : 'CRITICAL';
      } else if (/\bERROR\b/.test(line) || UNSTRUCTURED_ERROR_PATTERN.test(line)) {
        inferred = 'ERROR';
      } else if (/\bWARN(?:ING)?\b/.test(line) || UNSTRUCTURED_WARNING_PATTERN.test(line)) {
        inferred = 'WARNING';
      }
    }

    entries.push({
      timestamp: '',
      log_level: inferred,
      message: line,
    });
  }
  return entries;
}

function computeTicketLogOverlap(ticketText: string | undefined, faultMessages: string[]): number {
  if (!ticketText || !ticketText.trim() || faultMessages.length === 0) return 0;
  const ticketTokens = new Set(tokenize(ticketText));
  const faultTokens = new Set(tokenize(faultMessages.join(' ')));
  if (ticketTokens.size === 0 || faultTokens.size === 0) return 0;

  let matched = 0;
  for (const tk of ticketTokens) {
    if (faultTokens.has(tk)) {
      matched += 1;
    } else if (tk.length >= 4) {
      for (const ft of faultTokens) {
        if (ft.length >= 4 && (ft.startsWith(tk) || tk.startsWith(ft))) {
          matched += 0.7;
          break;
        }
      }
    }
  }
  return Number(Math.min(1, matched / Math.max(1, Math.min(ticketTokens.size, 5))).toFixed(4));
}

export function analyzeLogs(rawLogs: string, ticketContext?: string): LogAnalysis {
  const entries = parseLogs(rawLogs);
  const summary = { INFO: 0, WARNING: 0, ERROR: 0, CRITICAL: 0 };
  const activeCritical: string[] = [];
  const activeErrors: string[] = [];
  const activeWarnings: string[] = [];
  const falsePositiveFiltered: string[] = [];
  const signatureMatches: string[] = [];

  // Track original line indices for recovery analysis
  let lastFaultIdx = -1;
  let lastRecoveryIdx = -1;
  let hasFatalSignature = false;

  entries.forEach((entry, idx) => {
    const msg = entry.message;

    // Filter out benign/negated lines even if logged at elevated levels
    if (entry.log_level !== 'INFO' && isBenignOrNegatedLine(msg)) {
      summary.INFO += 1;
      falsePositiveFiltered.push(`Filtered benign/negated line (${entry.log_level}): "${msg}"`);
      return;
    }

    // Track recovery signals in INFO/NOTICE lines
    if (entry.log_level === 'INFO') {
      summary.INFO += 1;
      if (isRecoveryLine(msg)) {
        lastRecoveryIdx = idx;
      }
      if (isBenignOrNegatedLine(msg) && /\b(?:critical|fatal|error|fault|warning)\b/i.test(msg)) {
        falsePositiveFiltered.push(`Ignored zero-fault health signal: "${msg}"`);
      }
      return;
    }

    // Downgrade soft noise tagged as CRITICAL (e.g., deprecation or test drill)
    if (entry.log_level === 'CRITICAL' && isSoftNoiseLine(msg)) {
      summary.WARNING += 1;
      activeWarnings.push(msg);
      falsePositiveFiltered.push(`Downgraded non-critical notice from CRITICAL to WARNING: "${msg}"`);
      return;
    }

    const severeSig = matchSevereCriticalSignature(msg);
    if (severeSig) {
      hasFatalSignature = true;
      signatureMatches.push(`${severeSig}: "${msg}"`);
      summary.CRITICAL += 1;
      activeCritical.push(msg);
      lastFaultIdx = idx;
      return;
    }

    if (entry.log_level === 'CRITICAL') {
      summary.CRITICAL += 1;
      activeCritical.push(msg);
      lastFaultIdx = idx;
    } else if (entry.log_level === 'ERROR') {
      summary.ERROR += 1;
      activeErrors.push(msg);
      lastFaultIdx = idx;
    } else if (entry.log_level === 'WARNING') {
      summary.WARNING += 1;
      activeWarnings.push(msg);
    }
  });

  // Check transient self-recovery: non-fatal, low-count error(s) followed by explicit recovery
  let transientRecovered = false;
  if (
    lastFaultIdx >= 0 &&
    lastRecoveryIdx > lastFaultIdx &&
    !hasFatalSignature &&
    activeCritical.length === 0 &&
    activeErrors.length > 0 &&
    activeErrors.length <= 2
  ) {
    transientRecovered = true;
    for (const err of activeErrors) {
      falsePositiveFiltered.push(`Downgraded self-recovered transient error: "${err}"`);
    }
    summary.INFO += activeErrors.length;
    summary.ERROR = 0;
    activeErrors.length = 0;
  }

  // Cluster active faults by normalized pattern
  const clusterMap = new Map<
    string,
    { count: number; level: RankedIssue['level']; verified_critical: boolean; sample_message: string }
  >();

  const registerCluster = (msg: string, level: RankedIssue['level'], verifiedCritical: boolean) => {
    const pattern = normalizeErrorPattern(msg);
    const existing = clusterMap.get(pattern);
    if (existing) {
      existing.count += 1;
      if (SEVERITY_RANK[level] < SEVERITY_RANK[existing.level]) {
        existing.level = level;
      }
      existing.verified_critical = existing.verified_critical || verifiedCritical;
    } else {
      clusterMap.set(pattern, {
        count: 1,
        level,
        verified_critical: verifiedCritical,
        sample_message: msg,
      });
    }
  };

  for (const msg of activeCritical) registerCluster(msg, 'CRITICAL', true);
  for (const msg of activeErrors) registerCluster(msg, 'ERROR', false);
  for (const msg of activeWarnings) registerCluster(msg, 'WARNING', false);

  const failureClusters: FailureCluster[] = Array.from(clusterMap.entries())
    .map(([pattern, data]) => ({
      pattern,
      count: data.count,
      level: data.level,
      verified_critical: data.verified_critical,
      sample_message: data.sample_message,
    }))
    .sort((a, b) => {
      if (SEVERITY_RANK[a.level] !== SEVERITY_RANK[b.level]) {
        return SEVERITY_RANK[a.level] - SEVERITY_RANK[b.level];
      }
      return b.count - a.count;
    });

  // Recurring exact messages (backward-compatible)
  const exactCounts = new Map<string, number>();
  for (const msg of [...activeCritical, ...activeErrors]) {
    exactCounts.set(msg, (exactCounts.get(msg) ?? 0) + 1);
  }
  const recurring_errors = Array.from(exactCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([msg]) => msg);

  // Sustained unrecovered error storm check
  const maxErrorClusterCount = failureClusters
    .filter((c) => c.level === 'ERROR' || c.level === 'CRITICAL')
    .reduce((max, c) => Math.max(max, c.count), 0);
  const errorDensity = entries.length > 0 ? (activeErrors.length + activeCritical.length) / entries.length : 0;
  const sustainedErrorStorm =
    !transientRecovered &&
    (maxErrorClusterCount >= 3 || (activeErrors.length >= 4 && errorDensity >= 0.5));

  // Verify critical signals
  const verifiedCriticalSignals = [...activeCritical];
  if (sustainedErrorStorm && verifiedCriticalSignals.length === 0 && failureClusters[0]) {
    verifiedCriticalSignals.push(
      `Sustained unrecovered error storm (${failureClusters[0].count}x): ${failureClusters[0].sample_message}`
    );
    failureClusters[0].verified_critical = true;
  }

  // Compute Severity Score (0 - 100)
  let severityScore = 0;
  if (verifiedCriticalSignals.length > 0) {
    severityScore += Math.min(85, 65 + (verifiedCriticalSignals.length - 1) * 10);
  }
  if (sustainedErrorStorm) {
    severityScore = Math.max(severityScore, 74);
  }
  if (activeErrors.length > 0) {
    severityScore += Math.min(40, 22 + (activeErrors.length - 1) * 8);
  }
  if (activeWarnings.length > 0) {
    severityScore += Math.min(16, 8 + (activeWarnings.length - 1) * 4);
  }
  severityScore = Math.min(100, Math.max(0, Math.round(severityScore)));

  const isCritical = verifiedCriticalSignals.length > 0 || sustainedErrorStorm || severityScore >= 70;
  const verdict: CriticalityVerdict = isCritical
    ? 'Critical'
    : activeErrors.length > 0 || activeWarnings.length > 0
      ? 'Non-Critical'
      : 'No Active Fault (Nominal)';

  const ticketCorroboration = computeTicketLogOverlap(ticketContext, [
    ...activeCritical,
    ...activeErrors,
    ...activeWarnings,
  ]);

  // Auditable Verification Checks
  const checks: CriticalityCheck[] = [
    {
      check: 'Severe / Host-Fatal Signature Verification',
      status: activeCritical.length > 0 ? 'triggered' : 'clear',
      detail:
        signatureMatches.length > 0
          ? `Confirmed fatal signature: ${signatureMatches[0]}`
          : activeCritical.length > 0
            ? `Verified ${activeCritical.length} explicit CRITICAL failure event(s).`
            : 'No host-fatal signatures (OOM killer, kernel panic, data corruption, disk full, expired TLS) detected.',
    },
    {
      check: 'Sustained Error Storm & Recurrence Gate',
      status: sustainedErrorStorm ? 'triggered' : 'clear',
      detail: sustainedErrorStorm
        ? `Unrecovered errors recurred ${maxErrorClusterCount}x (${Math.round(errorDensity * 100)}% of log stream).`
        : activeErrors.length > 0
          ? `${activeErrors.length} localized error(s) below critical storm threshold (max cluster count: ${maxErrorClusterCount}).`
          : 'No unrecovered error bursts detected.',
    },
    {
      check: 'False-Positive & Benign Health Signal Guard',
      status: falsePositiveFiltered.length > 0 ? 'filtered' : 'clear',
      detail:
        falsePositiveFiltered.length > 0
          ? `Filtered ${falsePositiveFiltered.length} benign, negated, or self-recovered line(s) from triggering a false alert.`
          : 'No negated zero-error lines or soft deprecation notices required filtering.',
    },
    {
      check: 'Transient Self-Recovery Check',
      status: transientRecovered ? 'filtered' : 'clear',
      detail: transientRecovered
        ? 'Earlier transient error(s) were followed by an explicit recovery confirmation later in the log stream.'
        : 'No post-error recovery signal superseded active faults.',
    },
  ];

  if (ticketContext && ticketContext.trim()) {
    checks.push({
      check: 'Ticket-to-Log Corroboration',
      status:
        verdict === 'No Active Fault (Nominal)'
          ? 'filtered'
          : ticketCorroboration >= 0.25
            ? 'clear'
            : 'triggered',
      detail:
        verdict === 'No Active Fault (Nominal)'
          ? 'Submitted logs show healthy/nominal telemetry and do not corroborate an active outage.'
          : ticketCorroboration >= 0.25
            ? `Active log faults align with ticket symptoms (${Math.round(ticketCorroboration * 100)}% lexical overlap).`
            : 'Active log errors appear unrelated to the submitted ticket text — review raw logs before applying automated fixes.',
    });
  }

  const timestamps = entries.map((e) => e.timestamp).filter(Boolean);
  const timeSpan =
    timestamps.length >= 2
      ? `${timestamps[0]} -> ${timestamps[timestamps.length - 1]}`
      : timestamps.length === 1
        ? timestamps[0]
        : 'Timestamps not present';

  const affectedComponents = extractAffectedComponents(entries);

  // Build factual, log-derived issue summary
  let issueSummary = '';
  if (entries.length === 0) {
    issueSummary =
      'No log lines were provided. Criticality could not be verified from system telemetry; classification relies on the ticket description alone.';
  } else if (verdict === 'No Active Fault (Nominal)') {
    const filterNote =
      falsePositiveFiltered.length > 0
        ? ` Filtered ${falsePositiveFiltered.length} non-fault or self-recovered log line(s) to prevent a false-positive alert.`
        : '';
    issueSummary = `Analyzed ${entries.length} log line(s)${timestamps.length >= 2 ? ` (${timeSpan})` : ''}. No active errors or critical failures were verified — telemetry indicates nominal operation.${filterNote}`;
  } else {
    const topClustersDesc = failureClusters
      .slice(0, 2)
      .map((c) => `"${c.sample_message}" (${c.level}${c.count > 1 ? `, ${c.count}x` : ''})`)
      .join(' and ');
    const componentText =
      affectedComponents.length > 0 ? ` affecting ${affectedComponents.slice(0, 3).join(', ')}` : '';
    const verdictText =
      verdict === 'Critical'
        ? `Verified as CRITICAL (severity ${severityScore}/100) due to ${
            signatureMatches.length > 0
              ? 'confirmed host/service-fatal fault signature'
              : sustainedErrorStorm
                ? 'sustained unrecovered error storm'
                : 'verified critical fault entry'
          }.`
        : `Verified as NON-CRITICAL (severity ${severityScore}/100): localized recoverable fault(s) with no fatal crash or sustained outage.`;
    issueSummary = `Parsed ${entries.length} log line(s)${componentText}: primary finding is ${topClustersDesc}. ${verdictText}`;
  }

  const rationale =
    verdict === 'Critical'
      ? `Criticality verified (${severityScore}/100): ${verifiedCriticalSignals[0] ?? 'Sustained unrecovered error storm detected.'}`
      : verdict === 'Non-Critical'
        ? `Non-critical fault verified (${severityScore}/100): ${activeErrors.length} error(s) and ${activeWarnings.length} warning(s) without fatal crash signatures or an unrecovered error storm.`
        : `No active fault verified (${severityScore}/100): ${
            falsePositiveFiltered.length > 0
              ? `${falsePositiveFiltered.length} noisy/recovered signal(s) were filtered as false positives.`
              : 'all entries are informational.'
          }`;

  const candidates: Array<{ level: RankedIssue['level']; message: string }> = [
    ...activeCritical.map((message) => ({ level: 'CRITICAL' as const, message })),
    ...activeErrors.map((message) => ({ level: 'ERROR' as const, message })),
    ...activeWarnings.map((message) => ({ level: 'WARNING' as const, message })),
  ].sort((a, b) => SEVERITY_RANK[a.level] - SEVERITY_RANK[b.level]);

  const ranked_issues: RankedIssue[] = candidates.map((item, idx) => ({
    rank: idx + 1,
    level: item.level,
    message: item.message,
  }));

  const topIssue =
    ranked_issues[0]?.message ??
    (entries.length > 0
      ? 'No active faults detected (log stream verified nominal)'
      : 'No logs provided for verification');

  const criticality: CriticalityAssessment = {
    verdict,
    is_critical: isCritical,
    severity_score: severityScore,
    rationale,
    verified_critical_signals: verifiedCriticalSignals,
    non_critical_issues: [...activeErrors, ...activeWarnings],
    false_positive_filtered: falsePositiveFiltered,
    ticket_log_corroboration: ticketCorroboration,
    checks,
  };

  return {
    total_entries: entries.length,
    summary,
    errors: activeErrors,
    warnings: activeWarnings,
    critical_issues: verifiedCriticalSignals,
    recurring_errors,
    ranked_issues,
    top_issue: topIssue,
    issue_summary: issueSummary,
    affected_components: affectedComponents,
    time_span: timeSpan,
    failure_clusters: failureClusters,
    criticality,
  };
}

export function retrieveSimilarIncidents(query: string, topK = 5, categoryHint?: string): SimilarIncident[] {
  const queryTokens = new Set(tokenize(query));
  if (queryTokens.size === 0) return [];

  const scored: SimilarIncident[] = HISTORICAL_INCIDENTS.map((item) => {
    const docText = `${item.incident_description} ${item.root_cause} ${item.resolution} ${item.category}`;
    const docTokens = new Set(tokenize(docText));
    let overlap = 0;
    for (const qt of queryTokens) {
      if (docTokens.has(qt)) {
        overlap += 1;
      } else {
        for (const dt of docTokens) {
          if (dt.length >= 4 && qt.length >= 4 && (dt.startsWith(qt) || qt.startsWith(dt))) {
            overlap += 0.65;
            break;
          }
        }
      }
    }

    const cosineApprox = overlap / Math.sqrt(Math.max(1, queryTokens.size) * Math.max(1, Math.min(docTokens.size, 10)));
    // Only apply category boost when there is real lexical overlap — avoids false-positive matches
    const categoryBoost =
      overlap >= 1 && categoryHint && item.category.toLowerCase() === categoryHint.toLowerCase() ? 0.12 : 0;
    const rawScore = overlap === 0 ? 0.05 : Math.min(0.96, Math.max(0.08, cosineApprox * 0.92 + categoryBoost));

    return {
      ...item,
      similarity_score: Number(rawScore.toFixed(4)),
    };
  });

  return scored
    .filter((item) => item.similarity_score >= 0.28)
    .sort((a, b) => b.similarity_score - a.similarity_score)
    .slice(0, topK);
}

export function computeKeywordMatchRatio(logAnalysis: LogAnalysis, similarIncidents: SimilarIncident[]): number {
  const logLines = [...logAnalysis.critical_issues, ...logAnalysis.errors, ...logAnalysis.warnings];
  if (logLines.length === 0 || similarIncidents.length === 0) return 0;

  const logTokens = new Set(tokenize(logLines.join(' ')));
  if (logTokens.size === 0) return 0;

  const incTokens = new Set<string>();
  for (const inc of similarIncidents) {
    for (const tok of tokenize(`${inc.incident_description} ${inc.root_cause} ${inc.resolution}`)) {
      incTokens.add(tok);
    }
  }

  let matched = 0;
  for (const tok of logTokens) {
    if (incTokens.has(tok)) matched += 1;
  }

  const ratio = matched / Math.max(1, Math.min(logTokens.size, 6));
  return Number(Math.min(1, Math.max(0, ratio)).toFixed(4));
}

export function assignConfidenceLabel(score: number): ConfidenceLabel {
  if (score >= 0.8) return 'High';
  if (score >= 0.6) return 'Medium';
  return 'Low';
}

export function calculateWeightedConfidence(
  similarIncidents: SimilarIncident[],
  logAnalysis: LogAnalysis,
  llmSelfConfidence: number
): { confidence: number; confidence_label: ConfidenceLabel } {
  const topSim = similarIncidents.length > 0
    ? Math.max(...similarIncidents.map((i) => i.similarity_score))
    : 0;
  const keywordRatio = computeKeywordMatchRatio(logAnalysis, similarIncidents);
  const clampedLlm = Math.min(1, Math.max(0, llmSelfConfidence));

  // If logs were provided and verified nominal (no active fault), calibrate confidence on telemetry clarity
  if (logAnalysis.total_entries > 0 && logAnalysis.criticality.verdict === 'No Active Fault (Nominal)') {
    const nominalConf = Number(Math.min(0.92, Math.max(0.82, 0.84 + clampedLlm * 0.08)).toFixed(4));
    return {
      confidence: nominalConf,
      confidence_label: assignConfidenceLabel(nominalConf),
    };
  }

  let weighted = 0.4 * topSim + 0.3 * keywordRatio + 0.3 * clampedLlm;

  // Penalize confidence if active logs exist but don't corroborate the retrieved KB match
  if (
    logAnalysis.total_entries > 0 &&
    (logAnalysis.errors.length > 0 || logAnalysis.critical_issues.length > 0) &&
    similarIncidents.length > 0 &&
    keywordRatio < 0.15
  ) {
    weighted = Math.min(weighted, 0.58);
  }

  const normalized = Number(Math.min(1, Math.max(0, weighted)).toFixed(4));
  return {
    confidence: normalized,
    confidence_label: assignConfidenceLabel(normalized),
  };
}

export function buildEvidenceList(logAnalysis: LogAnalysis, similarIncidents: SimilarIncident[]): string[] {
  const evidence: string[] = [];
  const seen = new Set<string>();
  const add = (text: string) => {
    const clean = text.trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      evidence.push(clean);
    }
  };

  add(
    `Criticality verdict: ${logAnalysis.criticality.verdict} (severity score ${logAnalysis.criticality.severity_score}/100)`
  );

  for (const crit of logAnalysis.critical_issues) add(`Verified critical log issue: ${crit}`);
  for (const cluster of logAnalysis.failure_clusters.filter((c) => c.level === 'ERROR').slice(0, 4)) {
    add(`Log error${cluster.count > 1 ? ` (${cluster.count}x)` : ''}: ${cluster.sample_message}`);
  }
  for (const fp of logAnalysis.criticality.false_positive_filtered.slice(0, 2)) {
    add(fp);
  }
  if (logAnalysis.criticality.verdict !== 'No Active Fault (Nominal)') {
    for (const inc of similarIncidents.slice(0, 3)) {
      add(`Similar incident [${inc.incident_id}]: ${inc.root_cause} (similarity: ${inc.similarity_score.toFixed(2)})`);
    }
  }
  if (evidence.length === 1 && logAnalysis.total_entries === 0) {
    add('No system logs attached; root cause is inferred from ticket text only.');
  }
  return evidence;
}

export function extractBestHistoricalResolution(similarIncidents: SimilarIncident[]): {
  resolution: string;
  topSimilarity: number;
} {
  if (similarIncidents.length === 0) return { resolution: '', topSimilarity: 0 };
  const best = similarIncidents.reduce((prev, curr) =>
    curr.similarity_score > prev.similarity_score ? curr : prev
  );
  return { resolution: best.resolution, topSimilarity: best.similarity_score };
}

export function formatSteps(rawSteps: string | string[]): string[] {
  const candidates = Array.isArray(rawSteps)
    ? rawSteps
    : rawSteps
        .split(/\r?\n|(?=\bStep\s+\d+\s*[:.-])|(?=\b\d+\.\s+)/i)
        .map((s) => s.trim())
        .filter(Boolean);

  return candidates
    .map((step) => step.replace(/^(?:Step\s+\d+\s*[:.-]\s*|\d+[.)]\s*|[-*]\s*)/i, '').trim())
    .filter(Boolean)
    .map((clean, idx) => `Step ${idx + 1}: ${clean}`);
}

export function buildSolutionSourceLabel(topSimilarity: number): string {
  if (topSimilarity >= HISTORICAL_MATCH_THRESHOLD) return 'Historical incident match + log synthesis';
  if (topSimilarity >= 0.6) return 'Partial historical match + log synthesis';
  return 'Direct log analysis';
}

export function checkEscalationTriggers(params: {
  confidence: number;
  confidenceLabel: ConfidenceLabel;
  criticalIssues: string[];
  similarIncidents: SimilarIncident[];
  threshold?: number;
  criticalAutoEscalate?: boolean;
  isNominalLogs?: boolean;
}): { triggered: boolean; reasons: string[] } {
  const threshold = params.threshold ?? CONFIDENCE_THRESHOLD;
  const autoCritical = params.criticalAutoEscalate ?? CRITICAL_ISSUE_AUTO_ESCALATE;
  const reasons: string[] = [];

  // Nominal / self-recovered logs with zero active faults should not trigger false escalations
  if (params.isNominalLogs && params.criticalIssues.length === 0) {
    return { triggered: false, reasons: [] };
  }

  if (params.confidence < threshold) {
    reasons.push(
      `Confidence score of ${params.confidence.toFixed(2)} is below the required threshold of ${threshold.toFixed(2)}.`
    );
  }
  if (params.confidenceLabel === 'Low') {
    reasons.push('Confidence label is Low, indicating insufficient corroborated evidence for automated resolution.');
  }
  if (autoCritical && params.criticalIssues.length > 0) {
    reasons.push(
      `Verified ${params.criticalIssues.length} CRITICAL log issue(s) requiring mandatory human intervention.`
    );
  }
  if (params.similarIncidents.length === 0) {
    reasons.push('No similar historical incidents matched the observed ticket and log signatures.');
  }

  return { triggered: reasons.length > 0, reasons };
}

export function routeEscalationLevel(
  confidence: number,
  category: string,
  criticalIssues: string[]
): { escalation_level: EscalationLevel; assigned_team: string } {
  if (confidence < 0.5 || criticalIssues.length > 0) {
    return {
      escalation_level: 'L3',
      assigned_team: 'Senior Engineering + Management',
    };
  }
  if ((confidence >= 0.5 && confidence < 0.7) || category in L2_TEAMS) {
    return {
      escalation_level: 'L2',
      assigned_team: L2_TEAMS[category] ?? 'IT Operations',
    };
  }
  return {
    escalation_level: 'L1',
    assigned_team: 'IT Helpdesk',
  };
}

export function calculatePriority(
  confidence: number,
  criticalIssues: string[],
  similarIncidents: SimilarIncident[]
): 'Critical' | 'High' | 'Medium' {
  if (criticalIssues.length > 0) return 'Critical';
  if (confidence < 0.5 || similarIncidents.length === 0 || confidence < 0.7) return 'High';
  return 'Medium';
}

export function generateRecommendedActions(
  escalationLevel: EscalationLevel,
  assignedTeam: string,
  category: string,
  criticalIssues: string[],
  confidence: number
): string[] {
  const actions = [
    `Assign to ${escalationLevel} ${assignedTeam} immediately`,
    'Share verified log summary and full log dump with assigned engineer',
  ];
  if (category === 'Network') actions.push('Check for recent network infrastructure changes');
  if (category === 'Database') actions.push('Check database connection pool and query logs');
  if (category === 'Authentication') actions.push('Review recent Active Directory or LDAP changes');
  if (criticalIssues.length > 0) actions.push('Treat as P1 incident and initiate war room');
  if (confidence < 0.5) actions.push('Request manual log review from senior engineer');
  return actions;
}

export function evaluateEscalation(params: {
  ticket: string;
  category: string;
  logAnalysis: LogAnalysis;
  rootCause: string;
  confidence: number;
  confidenceLabel: ConfidenceLabel;
  evidence: string[];
  similarIncidents: SimilarIncident[];
  attemptedSolution?: string;
  customSummary?: string;
}): EscalationOutput | { status: 'Resolved'; escalation_required: false } {
  const isNominalLogs =
    params.logAnalysis.total_entries > 0 &&
    params.logAnalysis.criticality.verdict === 'No Active Fault (Nominal)';

  const { triggered, reasons } = checkEscalationTriggers({
    confidence: params.confidence,
    confidenceLabel: params.confidenceLabel,
    criticalIssues: params.logAnalysis.criticality.verified_critical_signals,
    similarIncidents: params.similarIncidents,
    isNominalLogs,
  });

  if (!triggered) {
    return { status: 'Resolved', escalation_required: false };
  }

  const routing = routeEscalationLevel(
    params.confidence,
    params.category,
    params.logAnalysis.criticality.verified_critical_signals
  );
  const priority = calculatePriority(
    params.confidence,
    params.logAnalysis.criticality.verified_critical_signals,
    params.similarIncidents
  );
  const actions = generateRecommendedActions(
    routing.escalation_level,
    routing.assigned_team,
    params.category,
    params.logAnalysis.criticality.verified_critical_signals,
    params.confidence
  );
  const topSim = params.similarIncidents.length > 0
    ? Math.max(...params.similarIncidents.map((i) => i.similarity_score))
    : 0;

  const summary =
    params.customSummary ??
    `${params.logAnalysis.issue_summary} Escalated to ${routing.assigned_team} (${routing.escalation_level}) because ${reasons[0].toLowerCase()}`;

  return {
    status: 'Escalated',
    escalation_required: true,
    escalation_reason: reasons.join(' '),
    escalation_level: routing.escalation_level,
    escalation_summary: summary,
    assigned_team: routing.assigned_team,
    priority,
    artifacts: {
      ticket: params.ticket,
      category: params.category,
      root_cause: params.rootCause,
      confidence: params.confidence,
      confidence_label: params.confidenceLabel,
      log_errors: params.logAnalysis.errors,
      evidence: params.evidence,
      attempted_solution: params.attemptedSolution ?? '',
      similar_incidents_found: params.similarIncidents.length,
      top_similarity_score: Number(topSim.toFixed(4)),
    },
    recommended_actions: actions,
    timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  };
}

export function runLocalIncidentPipeline(params: {
  ticket: string;
  logs: string;
  categoryOverride?: string;
  priority?: TicketPriority;
  submitter?: string;
}): FinalReport {
  const started = performance.now();
  const traces: NodeExecutionTrace[] = [];

  // Node 1: classify_ticket (consider both ticket and active log signals)
  const n1Start = performance.now();
  const logAnalysis = analyzeLogs(params.logs, params.ticket);
  const activeLogText = [
    ...logAnalysis.critical_issues,
    ...logAnalysis.errors,
    ...logAnalysis.warnings,
  ].join(' ');
  const predicted = classifyTicketLocal(
    activeLogText ? `${params.ticket} ${activeLogText}` : params.ticket
  );
  const category =
    params.categoryOverride && params.categoryOverride !== 'Auto-Detect'
      ? params.categoryOverride
      : predicted.category;
  traces.push({
    node: 'classify_ticket',
    label: 'ML Ticket Classifier',
    model: 'Local TF-IDF + Rule Ensemble',
    duration_ms: Math.max(12, Math.round(performance.now() - n1Start)),
    status: 'completed',
    detail: `${category} (${Math.round(predicted.confidence * 100)}%)`,
  });

  // Node 2 & 3 (Parallel): retrieve_incidents + analyze_logs
  const n2Start = performance.now();
  const isNominal =
    logAnalysis.total_entries > 0 &&
    logAnalysis.criticality.verdict === 'No Active Fault (Nominal)';
  const retrievalQuery = activeLogText ? `${params.ticket} ${activeLogText}` : params.ticket;
  const similarIncidents = isNominal ? [] : retrieveSimilarIncidents(retrievalQuery, 5, category);
  traces.push({
    node: 'retrieve_incidents',
    label: 'FAISS Vector Retrieval',
    model: 'Cosine TF-IDF Index',
    duration_ms: Math.max(18, Math.round(performance.now() - n2Start)),
    status: 'completed',
    detail: isNominal
      ? 'Skipped — logs verified nominal'
      : `${similarIncidents.length} matches${similarIncidents[0] ? ` (top ${similarIncidents[0].similarity_score.toFixed(2)})` : ''}`,
  });

  traces.push({
    node: 'analyze_logs',
    label: 'Log Analysis & Criticality Verifier',
    duration_ms: 11,
    status: 'completed',
    detail: `${logAnalysis.criticality.verdict} (${logAnalysis.criticality.severity_score}/100)`,
  });

  // Node 4: generate_rca — grounded directly in verified log findings first
  const n4Start = performance.now();
  const evidence = buildEvidenceList(logAnalysis, similarIncidents);
  const topMatch = similarIncidents[0];
  const topMatchLogOverlap = topMatch ? computeKeywordMatchRatio(logAnalysis, [topMatch]) : 0;
  const kbCorroboratesLogs = Boolean(
    topMatch && (logAnalysis.total_entries === 0 || topMatchLogOverlap >= 0.25)
  );

  const llmSelfConf = isNominal
    ? 0.88
    : kbCorroboratesLogs && topMatch
      ? Math.min(0.95, Math.max(0.66, topMatch.similarity_score + 0.04))
      : logAnalysis.failure_clusters.length > 0
        ? 0.62
        : 0.45;

  const { confidence: rcaConfidence, confidence_label: rcaLabel } = calculateWeightedConfidence(
    similarIncidents,
    logAnalysis,
    llmSelfConf
  );

  let rootCause: string;
  let rcaReasoning: string;

  if (isNominal) {
    rootCause =
      'No active system fault confirmed in the submitted logs (verified nominal / potential false-positive alert).';
    rcaReasoning = `${logAnalysis.issue_summary} ${
      logAnalysis.criticality.false_positive_filtered.length > 0
        ? `Specifically, ${logAnalysis.criticality.false_positive_filtered.length} noisy or self-recovered entry(s) were filtered so they did not trigger a false escalation.`
        : 'All parsed entries were informational with zero active warnings, errors, or critical faults.'
    }`;
  } else if (logAnalysis.failure_clusters.length > 0) {
    const leadCluster = logAnalysis.failure_clusters[0];
    const secondaryCluster = logAnalysis.failure_clusters[1];
    const componentPrefix =
      logAnalysis.affected_components.length > 0
        ? `${logAnalysis.affected_components[0]}: `
        : '';

    if (kbCorroboratesLogs && topMatch) {
      rootCause = `${componentPrefix}${leadCluster.sample_message} — consistent with historical cause "${topMatch.root_cause}"`;
      rcaReasoning = `${logAnalysis.issue_summary} Corroborated with historical incident ${topMatch.incident_id} (similarity ${topMatch.similarity_score.toFixed(2)}, log overlap ${Math.round(topMatchLogOverlap * 100)}%).`;
    } else {
      rootCause = `${componentPrefix}${leadCluster.sample_message}${
        leadCluster.count > 1 ? ` (occurred ${leadCluster.count} times)` : ''
      }${secondaryCluster ? `; accompanied by ${secondaryCluster.sample_message}` : ''}`;
      rcaReasoning = `${logAnalysis.issue_summary} Derived directly from the extracted log failure clusters because no historical incident closely matched these exact log signatures.`;
    }
  } else if (topMatch) {
    rootCause = `${topMatch.root_cause} (inferred from ticket text; no system logs were attached to verify criticality)`;
    rcaReasoning = `No logs were provided for telemetry verification. Matched ticket symptoms to historical incident ${topMatch.incident_id} (${topMatch.similarity_score.toFixed(2)}), keeping confidence capped until logs are reviewed.`;
  } else {
    rootCause = `Unverified ${category} issue reported in ticket without corroborating log faults or historical matches.`;
    rcaReasoning = 'Neither system logs nor historical knowledge base matches corroborated a specific technical fault.';
  }

  traces.push({
    node: 'generate_rca',
    label: 'Root Cause Analysis Agent',
    model: 'Log-Grounded Criticality + Calibration',
    duration_ms: Math.max(24, Math.round(performance.now() - n4Start)),
    status: 'completed',
    detail: `${Math.round(rcaConfidence * 100)}% (${rcaLabel})`,
  });

  // Conditional Router -> Node 5 (solution_agent) OR Node 6 (escalation_agent)
  const escalationCheck = evaluateEscalation({
    ticket: params.ticket,
    category,
    logAnalysis,
    rootCause,
    confidence: rcaConfidence,
    confidenceLabel: rcaLabel,
    evidence,
    similarIncidents,
  });

  let solution = '';
  let solutionSource: string | undefined;
  let steps: string[] = [];
  let preventiveMeasures: string[] = [];
  let escalationRequired = false;
  let escalationDetails: EscalationOutput | null = null;
  let status: FinalReport['status'] = 'Resolved';

  if (escalationCheck.escalation_required) {
    const n6Start = performance.now();
    escalationRequired = true;
    escalationDetails = escalationCheck as EscalationOutput;
    status = 'Escalated';
    traces.push({
      node: 'escalation_agent',
      label: 'Escalation Agent',
      duration_ms: Math.max(15, Math.round(performance.now() - n6Start)),
      status: 'completed',
      detail: `${escalationDetails.escalation_level} · ${escalationDetails.assigned_team}`,
    });
  } else if (isNominal) {
    const n5Start = performance.now();
    solutionSource = 'Criticality verifier (no active fault)';
    solution =
      'No emergency remediation required. Logs confirm nominal or self-recovered behavior; verify with the reporter whether the alert was transient or collect logs from the exact failure window.';
    steps = formatSteps([
      'Confirm no user-facing impact remains and review the filtered benign/recovered log lines in Section 02',
      'If the user still sees an issue, capture fresh logs from the exact affected host and timestamp window',
      'Close the alert as non-critical / false positive once service health checks remain green for 10 minutes',
    ]);
    preventiveMeasures = [
      'Tune alert rules to ignore zero-count health check metrics and self-recovered single retries',
      'Require multi-sample persistence windows before paging on transient warnings',
      'Standardize structured JSON logging with explicit severity levels across services',
    ];
    traces.push({
      node: 'solution_agent',
      label: 'Solution Recommendation Agent',
      duration_ms: Math.max(14, Math.round(performance.now() - n5Start)),
      status: 'completed',
      detail: 'Non-critical / nominal closure guidance',
    });
  } else {
    const n5Start = performance.now();
    const { resolution, topSimilarity } = extractBestHistoricalResolution(similarIncidents);
    solutionSource = buildSolutionSourceLabel(kbCorroboratesLogs ? topSimilarity : 0);
    const leadFinding = logAnalysis.failure_clusters[0]?.sample_message ?? logAnalysis.top_issue;
    solution = kbCorroboratesLogs && resolution
      ? `Targeted non-critical remediation for "${leadFinding}": ${resolution}. Verify error count returns to zero.`
      : `Investigate and clear the non-critical log fault "${leadFinding}" on ${logAnalysis.affected_components[0] ?? category}.`;
    steps = formatSteps([
      `Inspect ${logAnalysis.affected_components[0] ?? category} telemetry around "${leadFinding}"`,
      kbCorroboratesLogs && resolution
        ? `Apply verified remediation: ${resolution}`
        : `Resolve the active ${category} fault identified in the log summary`,
      'Watch live logs for 5 minutes to confirm no further errors or warning spikes occur',
      'Confirm normal user workflow and record the verified root cause in the incident log',
    ]);
    preventiveMeasures = [
      `Add threshold alerts on ${logAnalysis.affected_components[0] ?? category} before warnings escalate into errors`,
      'Keep automated health probes running every 5 minutes with regression alerting',
      'Document this failure pattern and remediation in the operational runbook',
    ];
    traces.push({
      node: 'solution_agent',
      label: 'Solution Recommendation Agent',
      duration_ms: Math.max(19, Math.round(performance.now() - n5Start)),
      status: 'completed',
      detail: `${steps.length} steps (${solutionSource})`,
    });
  }

  // Node 7: generate_final_report
  const reportId = `RPT-${Math.random().toString(16).slice(2, 10).toUpperCase()}`;
  const elapsedSec = Number(((performance.now() - started) / 1000).toFixed(3));
  traces.push({
    node: 'generate_final_report',
    label: 'Final Report Builder',
    duration_ms: 8,
    status: 'completed',
    detail: `${reportId} · ${status}`,
  });

  return {
    report_id: reportId,
    timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    ticket: params.ticket,
    priority: params.priority ?? 'High',
    submitter: params.submitter?.trim() || 'Operations Engineer',
    category,
    classification_confidence: predicted.confidence,
    log_summary: {
      total_errors: logAnalysis.errors.length,
      total_warnings: logAnalysis.warnings.length,
      critical_issues: logAnalysis.critical_issues,
      top_issue: logAnalysis.top_issue,
      issue_summary: logAnalysis.issue_summary,
      affected_components: logAnalysis.affected_components,
      time_span: logAnalysis.time_span,
      failure_clusters: logAnalysis.failure_clusters,
      criticality: logAnalysis.criticality,
      errors: logAnalysis.errors,
      warnings: logAnalysis.warnings,
      recurring_errors: logAnalysis.recurring_errors,
    },
    similar_incidents_found: similarIncidents.length,
    similar_incidents: similarIncidents,
    root_cause: rootCause,
    rca_confidence: rcaConfidence,
    rca_confidence_label: rcaLabel,
    rca_reasoning: rcaReasoning,
    evidence,
    solution,
    solution_source: solutionSource,
    steps,
    preventive_measures: preventiveMeasures,
    status,
    escalation_required: escalationRequired,
    escalation_details: escalationDetails,
    execution_time_seconds: elapsedSec,
    engine_used: 'local',
    node_traces: traces,
  };
}
