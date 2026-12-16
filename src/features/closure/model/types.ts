// The data model from Part 3 of the build prompt. Template records hold the
// master checklist; each period holds its own copy of tasks, steps and
// reconciliations.

export type UserRole = 'Controller' | 'Preparer' | 'Reviewer' | 'CFO' | 'Viewer';

export interface User {
  id: string;
  name: string;
  initials: string;
  email: string;
  role: UserRole;
  /** The job the person does, shown beside their name. */
  title: string;
  active: boolean;
}

/** An owner role (e.g. AR Accountant) mapped to a person and a backup. */
export interface RoleAssignment {
  role: string;
  primaryId: string;
  backupId: string;
}

export interface Holiday {
  date: string;
  name: string;
}

export interface Company {
  name: string;
  materialityThreshold: number;
  evidenceRootPath: string;
  retentionYears: number;
}

export interface Phase {
  number: number;
  name: string;
  timing: string;
  focus: string;
}

/** When a template item applies: every month, quarter-ends (and year-end), or year-end only. */
export type Scope = 'always' | 'quarter' | 'year';

export interface TaskTemplate {
  ref: string;
  phase: number;
  area: string;
  name: string;
  gaap: string;
  /** Owner role label, e.g. "Treasury / GL Accountant": primary role, then backup role. */
  owner: string;
  closeDay: number;
  sortOrder: number;
  scope: Scope;
}

export interface StepTemplate {
  ref: string;
  taskRef: string;
  text: string;
  sortOrder: number;
  scope: Scope;
}

export type StepStatus = 'not_started' | 'in_progress' | 'complete' | 'na';

export interface Task {
  ref: string;
  phase: number;
  area: string;
  name: string;
  gaap: string;
  owner: string;
  closeDay: number;
  sortOrder: number;
  scope: Scope;
  ownerId: string;
  backupId: string;
  reviewerId: string;
  evidenceRef: string;
  comments: string;
  submittedAt?: string | undefined;
  preparerSignedBy?: string | undefined;
  preparerSignedAt?: string | undefined;
  reviewerSignedBy?: string | undefined;
  reviewerSignedAt?: string | undefined;
  /** A due date the Controller set by hand; kept when holidays or month-end move. */
  dueManual?: string | undefined;
  manualReason?: string | undefined;
  /** The Controller let work start before the inputs were done ("Start anyway"). */
  startedEarly?: boolean | undefined;
  overrideReason?: string | undefined;
  /** A task this one waits for was reopened after work here began. */
  inputChanged?: InputChange | undefined;
}

export interface InputChange {
  at: string;
  by: string;
  predecessorRef: string;
}

/** When a predecessor counts as done: Complete, or Complete and reviewed. */
export type DoneRule = 'complete' | 'reviewed';

/** Finish-to-start: `taskRef` waits for `predecessorRef`. */
export interface TaskDependency {
  taskRef: string;
  predecessorRef: string;
  doneRule: DoneRule;
}

export interface Step {
  ref: string;
  taskRef: string;
  text: string;
  sortOrder: number;
  scope: Scope;
  status: StepStatus;
  naReason?: string | undefined;
  preparerId?: string | undefined;
  /** When the step went In Progress. */
  startedAt?: string | undefined;
  datePrepared?: string | undefined;
  reviewerId?: string | undefined;
  dateReviewed?: string | undefined;
  evidenceRef: string;
  comments: string;
}

export type AccountCategory = 'Asset' | 'Liability' | 'Equity';

export interface Account {
  number: string;
  name: string;
  category: string;
  source: string;
  /** The owner role (e.g. Tax) whose person and backup see this account. */
  ownerRole?: string | undefined;
}

export interface Reconciliation {
  accountNumber: string;
  glBalance: number;
  /** Null until the support balance is entered. */
  supportBalance: number | null;
  /** Who is working the reconciliation; set when work starts. */
  ownerId?: string | undefined;
  /** Preparer sign-off. */
  preparerId?: string | undefined;
  datePrepared?: string | undefined;
  reviewerId?: string | undefined;
  dateReviewed?: string | undefined;
  openItems: string;
}

export type LinkedType = 'step' | 'task' | 'rec';

export interface Evidence {
  id: string;
  /** The uploaded file itself, when it was uploaded in this session. */
  blob?: Blob | undefined;
  linkedType: LinkedType;
  linkedId: string;
  fileName: string;
  size: number;
  storagePath: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface Comment {
  id: string;
  linkedType: LinkedType;
  linkedId: string;
  userId: string;
  text: string;
  mentions: string[];
  createdAt: string;
}

/** Draft: only the Controller sees it. Published: dates fixed and everyone told. */
export type PeriodStatus = 'draft' | 'published' | 'locked';

export interface Acknowledgement {
  userId: string;
  at: string;
}

export interface Period {
  id: string;
  monthEnd: string;
  /** Optional "status as-of date"; blank means today. */
  asOf: string | null;
  ownerId: string;
  status: PeriodStatus;
  publishedAt?: string | undefined;
  publishedBy?: string | undefined;
  /** People who pressed "Got it" on the published calendar. */
  acknowledgements: Acknowledgement[];
  /** This period's copy of the hand-off map. */
  dependencies: TaskDependency[];
  lockedBy?: string | undefined;
  lockedAt?: string | undefined;
  isQuarterEnd: boolean;
  isYearEnd: boolean;
  tasks: Task[];
  steps: Step[];
  recs: Reconciliation[];
  evidence: Evidence[];
  comments: Comment[];
}

/** A locked period from before the app, kept as a summary with its close pack. */
export interface ArchivedPeriod {
  id: string;
  monthEnd: string;
  target: string;
  lockedOn: string;
  closeDays: string;
  steps: number;
  total: number;
}

export interface AuditEvent {
  id: string;
  periodId: string;
  /** Local timestamp, `2027-01-05T10:40:00`. */
  at: string;
  userId: string;
  action: string;
  itemType: string;
  item: string;
  oldValue: string;
  newValue: string;
}

/** Appendix B of add-on 1: every notice the app sends. */
export type NoticeCode = 'N1' | 'N2' | 'N3' | 'N4' | 'N5' | 'N6' | 'N7' | 'N8' | 'N9' | 'N10' | 'N11' | 'N12' | 'N13' | 'N14' | 'N15';

export interface Notification {
  id: string;
  userId: string;
  code: NoticeCode;
  periodId: string;
  taskRef?: string | undefined;
  at: string;
  title: string;
  text: string;
  link: string;
  /** Event + task + person + date: the same notice is never stored twice. */
  dedupeKey: string;
  /** Also sent by email (at once, or in the morning digest). */
  emailed: boolean;
  read: boolean;
  readAt?: string | undefined;
}

/** An email the app would send. The prototype keeps them in an outbox instead. */
export interface Email {
  id: string;
  userId: string;
  to: string;
  at: string;
  /** A notice code, or "digest" for the morning email. */
  kind: NoticeCode | 'digest';
  subject: string;
  lines: string[];
  dedupeKey: string;
  attachment?: { fileName: string; content: string } | undefined;
}

export interface NotificationPreference {
  userId: string;
  /** Notice types this person gets in the app only. */
  emailOff: NoticeCode[];
  digestTime: string;
  timeZone: string;
}

export interface OutOfOffice {
  id: string;
  userId: string;
  from: string;
  to: string;
  backupId: string;
}

export interface ClosureState {
  company: Company;
  users: User[];
  currentUserId: string;
  roles: RoleAssignment[];
  holidays: Holiday[];
  phases: Phase[];
  taskTemplates: TaskTemplate[];
  stepTemplates: StepTemplate[];
  accounts: Account[];
  periods: Period[];
  archived: ArchivedPeriod[];
  activePeriodId: string;
  audit: AuditEvent[];
  notifications: Notification[];
  /** The template's hand-off map; each new period copies it. */
  dependencies: TaskDependency[];
  emails: Email[];
  preferences: NotificationPreference[];
  outOfOffice: OutOfOffice[];
}

/** Every change is stamped with who and when; the provider supplies both. */
export interface Ctx {
  by: string;
  at: string;
  today: string;
}

/** A change either returns the next state or a reason it was refused. */
export type Result = { ok: true; state: ClosureState; info?: string | undefined } | { ok: false; state: ClosureState; error: string };
