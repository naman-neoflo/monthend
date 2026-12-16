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

export interface Period {
  id: string;
  monthEnd: string;
  /** Optional "status as-of date"; blank means today. */
  asOf: string | null;
  ownerId: string;
  status: 'open' | 'locked';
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

export interface Notification {
  id: string;
  userId: string;
  at: string;
  text: string;
  link: string;
  read: boolean;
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
}

/** Every change is stamped with who and when; the provider supplies both. */
export interface Ctx {
  by: string;
  at: string;
  today: string;
}

/** A change either returns the next state or a reason it was refused. */
export type Result = { ok: true; state: ClosureState } | { ok: false; state: ClosureState; error: string };
