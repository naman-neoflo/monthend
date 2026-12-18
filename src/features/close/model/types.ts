/**
 * The month-end close, as records. Shaped like the data model in the build
 * prompt (section 10): companies, users and roles, the calendar, GL
 * accounts and their mapping, TB loads, the template, close tasks with
 * their checklist points, suggestions, reviews, chat, notifications,
 * jobs, rules, change requests, sign-offs and the audit log.
 *
 * There is no posting anywhere: no journal entry and no entry number.
 * The platform records only whether each checklist point is complied with.
 */

export type Role = 'Controller' | 'CFO' | 'Senior accountant' | 'Staff accountant' | 'FP&A' | 'Internal audit' | 'ERP / IT' | 'External';

export type TeamId = 'revenue' | 'ar' | 'ap' | 'payroll' | 'treasury' | 'intercompany' | 'tax' | 'gl' | 'fa' | 'fr';

export interface User {
  id: string;
  name: string;
  initials: string;
  email: string;
  /** Job title, shown under the name. */
  title: string;
  role: Role;
  /** Teams the person works in (makers) or reviews (checkers). */
  teams: TeamId[];
  /** What they do on the checklist: "Maker", "Checker", "Approver, locks period". */
  checklistRole: string;
  backupId?: string | undefined;
  active: boolean;
  /** Counted in the close's people. External users and IT are not. */
  inClose: boolean;
  /** First day of access (YYYY-MM-DD). */
  startDate?: string | undefined;
  /** Last day of access; required for External users (at most 90 days). */
  endDate?: string | undefined;
  mfa?: boolean | undefined;
  /** An External user waits for the Controller's approval before signing in. */
  pending?: boolean | undefined;
}

export interface Team {
  id: TeamId;
  name: string;
  /** The person the dashboard tile names. */
  ownerId: string;
  /** The manager who accepts, edits or rejects suggestions for the team. */
  managerId: string;
  /** Sub-areas the team covers, as Appendix A names them. */
  areas: string[];
}

export interface Company {
  code: string;
  name: string;
  country: string;
  currency: string;
  inClose: boolean;
  /** Runs inventory: the "if applicable" switch for INV tasks. */
  inventory: boolean;
  /** Optional entity-level flux threshold (amount), lower for small entities. */
  materiality?: number | undefined;
  parent?: string | undefined;
  holidayCalendar?: string | undefined;
  /** First close month the company is in (YYYY-MM); it joins from that close on. */
  firstClose: string;
}

export interface Holiday {
  date: string;
  name: string;
  /** Company codes it applies to; empty = every company. */
  companies: string[];
}

export type StatementLine =
  | 'cash'
  | 'ar'
  | 'contract-assets'
  | 'inventories'
  | 'prepaid'
  | 'ppe'
  | 'rou'
  | 'intangibles'
  | 'goodwill'
  | 'dta'
  | 'other-nca'
  | 'ap'
  | 'accrued'
  | 'deferred-rev'
  | 'lease-current'
  | 'debt-current'
  | 'debt-lt'
  | 'lease-nc'
  | 'deferred-rev-nc'
  | 'other-ncl'
  | 'common-stock'
  | 'apic'
  | 'aoci'
  | 'retained-earnings'
  | 'rev-subscription'
  | 'rev-services'
  | 'cor-subscription'
  | 'cor-services'
  | 'rnd'
  | 'snm'
  | 'gna'
  | 'interest'
  | 'other-income'
  | 'tax-provision';

export type Risk = 'High' | 'Medium' | 'Low';

/** One GL account and its mapping: area/team, maker, checker, risk, key control. */
export interface Account {
  code: string;
  name: string;
  company: string;
  /** Memo accounts carry process tasks (close management, legal) and never reach the TB. */
  kind: 'BS' | 'PL' | 'Memo';
  /** Null while unmapped: validation holds a TB that has one. */
  line: StatementLine | null;
  team: TeamId;
  area: string;
  makerId: string;
  checkerId: string;
  risk: Risk;
  keyControl: boolean;
  /** Which side a normal balance sits on. */
  normal: 'debit' | 'credit';
  /** Has a reconciliation task in the template. */
  reconciled: boolean;
  /** First seen this month: the new-account rule flags it. */
  isNew?: boolean;
  /** Tags the TB check rules read. */
  tags?: AccountTag[] | undefined;
}

export type AccountTag = 'suspense' | 'clearing' | 'recurring' | 'accrual' | 'prepaid' | 'fx' | 'debt' | 'deferred-rev' | 'revenue' | 'allowance' | 'ar' | 'obsolescence' | 'inventory' | 'payroll' | 'ic-receivable' | 'ic-payable' | 'equity';

/** One line of a TB load. Balance is signed: debit positive, credit negative. P&L balances are year to date. */
export interface TbLine {
  company: string;
  account: string;
  name: string;
  currency: string;
  balance: number;
}

export type TbSource = 'ERP pull' | 'Manual upload' | 'ERP refresh';

export interface ValidationCheck {
  id: 'columns' | 'balanced' | 'period' | 'mapped' | 'complete' | 'duplicates';
  label: string;
  passed: boolean;
  detail: string;
}

export interface TbLoad {
  id: string;
  periodId: string;
  version: number;
  source: TbSource;
  loadedBy: string;
  loadedAt: string;
  status: 'Validated' | 'Failed' | 'Held';
  checks: ValidationCheck[];
  /** Accounts in the ERP extract; the lines kept here are the mapped ones the close reads. */
  accountCount: number;
  lines: TbLine[];
  note?: string;
}

export type PeriodStatus = 'Setup' | 'TB pending' | 'Checklist proposed' | 'Released' | 'In progress' | 'Final review' | 'Locked' | 'Reopened';

export type PointStatus = 'Not started' | 'In process' | 'Completed' | 'Not applicable';

export type ReviewStatus = 'Open' | 'Submitted for review' | 'Approved' | 'Sent back' | 'Locked' | 'Reopened';

export interface Evidence {
  id: string;
  name: string;
  size: number;
  uploadedBy: string;
  at: string;
  sha256: string;
  /** The file itself, kept for small uploads so a checker can open it (A-08). */
  dataUrl?: string | undefined;
  mime?: string | undefined;
}

export interface ChecklistPoint {
  id: string;
  /** Position in the whole close's list. */
  slNo: number;
  text: string;
  status: PointStatus;
  evidenceRequired: boolean;
  evidence: Evidence[];
  naReason?: string;
  /** Who approved Not applicable; unset while it waits for approval. */
  naApprovedBy?: string;
  /** The AI flagged it "possibly not applicable"; only a person decides. */
  aiPossiblyNa?: string;
}

export interface ChatMessage {
  id: string;
  userId: string;
  at: string;
  body: string;
  /** User ids and team ids mentioned. */
  mentions: string[];
  attachment?: { name: string; size: number; sha256: string };
}

export type ReviewActionKind = 'submit' | 'approve' | 'send_back' | 'second_signoff' | 'reopen' | 'reassign' | 'na_approve';

export interface ReviewAction {
  kind: ReviewActionKind;
  userId: string;
  at: string;
  comment?: string;
}

export type TaskSource = 'Standard' | 'Suggested' | 'Manager';

/** One task for one account: its checklist points, maker, checker and review. */
export interface CloseTask {
  id: string;
  periodId: string;
  templateId?: string;
  suggestionId?: string;
  source: TaskSource;
  account: string;
  team: TeamId;
  area: string;
  title: string;
  description: string;
  makerId: string;
  checkerId: string;
  dueBd: number;
  keyControl: boolean;
  keyEstimate: boolean;
  /** Template id of the task this one waits on. */
  dependsOn?: string | undefined;
  /** Released with the calendar at BD-3 (due BD-3 to BD0) or with the main release on BD+1. */
  release: 'pre' | 'main';
  review: ReviewStatus;
  /** Controller (or CFO, when the Controller was the checker) second-level sign-off. */
  secondSignoff?: { userId: string; at: string };
  evidenceNote: string;
  points: ChecklistPoint[];
  messages: ChatMessage[];
  history: ReviewAction[];
  /** System-match note shown on the open checklist. */
  matchNote?: string;
  /** Shared with external users. */
  removed?: { by: string; at: string; reason: string };
}

export type RuleId = 'suspense' | 'no-rec' | 'new-account' | 'flux' | 'recurring-low' | 'stale' | 'wrong-sign' | 'intercompany' | 'deferred-rev' | 'reserve-ratio' | 'fx-debt' | 'payroll-headcount' | 'carry-forward';

export interface Rule {
  id: RuleId;
  name: string;
  proposes: string;
  team: string;
  enabled: boolean;
}

export interface Thresholds {
  fluxAmount: number;
  fluxPercent: number;
  manualJe: number;
  agedDays: number;
  contractReview: number;
  staleMonths: number;
  escalateControllerDays: number;
  escalateCfoDays: number;
  /** Recurring expense below this share of its average counts as "unusually low". */
  recurringLowShare: number;
  /** Reserve ratio moving by more than this many percentage points. */
  reserveRatioPts: number;
}

export type SuggestionDecision = 'Pending' | 'Accepted' | 'Edited' | 'Rejected';

export interface Suggestion {
  id: string;
  periodId: string;
  /** TB version that produced it. */
  tbVersion: number;
  rule: RuleId;
  account: string;
  team: TeamId;
  amount: number;
  comparison: string;
  reason: string;
  title: string;
  points: string[];
  makerId: string;
  checkerId: string;
  dueBd: number;
  decision: SuggestionDecision;
  decidedBy?: string;
  decidedAt?: string;
  decisionReason?: string;
  /** Written by the AI (deterministic rule first, the reason in plain English). */
  by: 'Rules + AI' | 'Rules only';
}

export interface Release {
  kind: 'pre' | 'main' | 'follow-up';
  at: string;
  by: string;
  points: number;
  people: number;
}

export interface Signoff {
  role: 'Controller' | 'CFO';
  userId: string;
  at: string;
}

export interface Finding {
  id: string;
  text: string;
  resolved: boolean;
}

export interface Period {
  id: string;
  /** Month end date, e.g. 2026-11-30. */
  monthEnd: string;
  status: PeriodStatus;
  releases: Release[];
  tbLoads: TbLoad[];
  suggestions: Suggestion[];
  tasks: CloseTask[];
  signoffs: Signoff[];
  lockedAt?: string;
  lockedBy?: string;
  erpLock?: { requestedAt: string; confirmedBy?: string; confirmedAt?: string };
  reopenings: { at: string; by: string; reason: string; relockedAt?: string }[];
  /** The AI was unavailable and the standard template went out (R9). */
  fallback?: boolean;
  postCloseAdjustments: number;
  /** Managers' notes on which suggestions were useful (step 7). */
  feedback: Record<string, 'useful' | 'not useful'>;
}

export type InboxKind = 'Trial balance' | 'Bank statements' | 'Subledgers' | 'Payroll register' | 'Intercompany schedule' | 'Manual upload';

export type InboxStatus = 'Processed' | 'Needs attention' | 'Scheduled' | 'Failed';

export interface InboxStep {
  label: 'Received' | 'Validated' | 'Checked' | 'Points suggested' | 'Approved and released';
  at?: string;
  detail: string;
  state: 'done' | 'waiting' | 'failed';
}

export interface InboxItem {
  id: string;
  periodId: string;
  kind: InboxKind;
  title: string;
  source: string;
  receivedAt: string;
  size: string;
  status: InboxStatus;
  /** What to do when it needs attention. */
  fix?: { label: string; action: 'map' | 'reupload'; accounts?: string[] };
  attention?: string;
  steps: InboxStep[];
  tbLoadId?: string;
}

export type JobId = 'tb-pull' | 'tb-refresh' | 'validation' | 'checks' | 'bank-feed' | 'daily-summary' | 'reminders' | 'escalation' | 'import' | 'evidence-pack';

export interface JobRun {
  id: string;
  job: JobId;
  label: string;
  startedAt: string;
  durationMs: number;
  result: 'Succeeded' | 'Held' | 'Failed' | 'Scheduled';
  output: string;
}

export type NoticeEvent =
  | 'TB loaded'
  | 'Validation failed'
  | 'Checklist ready for approval'
  | 'Task assigned'
  | 'Reminder'
  | 'Due today'
  | 'Overdue'
  | 'Submitted for review'
  | 'Sent back'
  | 'Escalation'
  | 'Chat'
  | 'TB refreshed'
  | 'Close locked'
  | 'Approved'
  | 'Change approval'
  | 'Shared with you'
  | 'Reopened'
  | 'Not applicable';

export interface Notice {
  id: string;
  userId: string;
  event: NoticeEvent;
  at: string;
  title: string;
  text: string;
  /** In-app route to open, as a path with query. */
  link: string;
  read: boolean;
  emailed: boolean;
  dedupeKey: string;
}

export interface Email {
  id: string;
  userId: string;
  at: string;
  subject: string;
  lines: string[];
  kind: NoticeEvent | 'Daily summary';
}

export interface Preference {
  userId: string;
  /** Events the person has turned email off for. Overdue and Escalation cannot be. */
  emailOff: NoticeEvent[];
  /** Extra in-app alerts the person added. */
  extraInApp: ('All chat on my teams' | 'Every status change on my accounts' | 'Suggestions for my team')[];
}

export interface AuditEntry {
  id: string;
  seq: number;
  at: string;
  userId: string;
  object: string;
  objectId: string;
  action: string;
  oldValue: string;
  newValue: string;
  /** Hash of this entry chained to the previous one's. */
  hash: string;
}

export type ChangeScope = 'This month only' | 'Template going forward' | 'Setting';

export interface ChangeRequest {
  id: string;
  at: string;
  object: string;
  change: string;
  oldValue: string;
  newValue: string;
  scope: ChangeScope;
  requestedBy: string;
  approverId: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  decidedAt?: string;
  reason?: string;
  /** What to apply on approval. */
  apply?: ChangeApply;
}

export type ChangeApply =
  | { kind: 'threshold'; key: keyof Thresholds; value: number }
  | { kind: 'template-edit'; templateId: string; patch: TemplatePatch }
  | { kind: 'template-add'; task: TemplateTask }
  | { kind: 'template-remove'; templateId: string }
  | { kind: 'upload-backup'; uploadId: string; backupId: string }
  | { kind: 'note' };

export interface TemplatePatch {
  title?: string;
  dueBd?: number;
  makerId?: string;
  checkerId?: string;
  evidence?: string;
}

export interface TemplateTask {
  id: string;
  team: TeamId;
  area: string;
  title: string;
  description: string;
  dueBd: number;
  evidence: string;
  keyControl: boolean;
  keyEstimate: boolean;
  dependsOn?: string | undefined;
  applicability: 'all' | 'public' | 'if-applicable';
  account: string;
  points: string[];
  makerId: string;
  checkerId: string;
  version: number;
  active: boolean;
}

export interface UploadDuty {
  id: string;
  data: string;
  responsibleId: string;
  dueBd: number;
  backupId: string;
}

export interface Connection {
  id: string;
  name: string;
  detail: string;
  status: 'Connected' | 'Template v3' | 'Error';
  lastSync?: string;
}

export interface Schedule {
  job: JobId;
  label: string;
  when: string;
}

export interface Share {
  id: string;
  userId: string;
  taskId: string;
  evidenceId: string;
  name: string;
  sharedBy: string;
  at: string;
  expires: string;
}

export interface ApprovalRule {
  id: string;
  item: string;
  approverId: string;
  backupId: string;
}

export interface CloseState {
  companyName: string;
  users: User[];
  teams: Team[];
  companies: Company[];
  holidays: Holiday[];
  accounts: Account[];
  template: TemplateTask[];
  templateVersion: { version: number; approvedAt: string; approvedBy: string };
  rules: Rule[];
  thresholds: Thresholds;
  periods: Period[];
  currentPeriodId: string;
  /** The simulated clock, local time: 2026-12-03T10:45. */
  now: string;
  inbox: InboxItem[];
  runs: JobRun[];
  notices: Notice[];
  emails: Email[];
  preferences: Preference[];
  audit: AuditEntry[];
  changes: ChangeRequest[];
  uploads: UploadDuty[];
  connections: Connection[];
  schedules: Schedule[];
  approvals: ApprovalRule[];
  shares: Share[];
  findings: Finding[];
  /** Simulate the AI vendor timing out on the next build (AT-10). */
  aiDown: boolean;
  /** Pending MFA for external users, by user id. */
  mfaPassed: string[];
  /** Budget by account code, month amount, for flux vs budget. */
  budget: Record<string, number>;
  /** The simulated ERP: what a pull returns for each period, before and after adjustments. */
  erp: Record<string, { v1: Record<string, number>; refresh: Record<string, number>; prior: Record<string, number>; priorMonth: Record<string, number> }>;
  /** Public company: EPS shown, public-company tasks issued. */
  isPublic: boolean;
  /** Payroll headcount, prior month and this month. */
  headcount: { prior: number; current: number };
  /** Template keys of suggestions accepted in prior months, for the 3-in-a-row rule. */
  acceptedHistory: Record<string, number>;
  /** Month-end balances for recent months, oldest first, where rules need them. */
  history: Record<string, number[]>;
  /** Items left open last month, carried into this month's checks. */
  openItems: { account: string; text: string; ownerId: string }[];
  /** Accounts in an ERP extract. */
  erpAccountCount: number;
  /** Counter for new record ids. */
  seq: number;
}

export type Result = { ok: true; state: CloseState; info?: string } | { ok: false; error: string };
