import type { ArchivedPeriod, Company, Holiday, RoleAssignment, User } from '../model/types';

/** The demo company from section 1.11 of the build prompt. */
export const COMPANY: Company = {
  name: 'Your Company Inc.',
  materialityThreshold: 1,
  evidenceRootPath: 'Close',
  retentionYears: 7,
};

/** Sample users for every role, so the screens in Part 2 can be reproduced. */
export const USERS: User[] = [
  { id: 'u-apatel', name: 'Anita Patel', initials: 'AP', email: 'anita.patel@yourcompany.example', role: 'Controller', title: 'Controller', active: true },
  { id: 'u-ewalker', name: 'Evan Walker', initials: 'EW', email: 'evan.walker@yourcompany.example', role: 'CFO', title: 'CFO', active: true },
  { id: 'u-hkim', name: 'Hana Kim', initials: 'HK', email: 'hana.kim@yourcompany.example', role: 'Reviewer', title: 'Senior Accountant', active: true },
  { id: 'u-mgarcia', name: 'Maria Garcia', initials: 'MG', email: 'maria.garcia@yourcompany.example', role: 'Preparer', title: 'Treasury', active: true },
  { id: 'u-jsmith', name: 'James Smith', initials: 'JS', email: 'james.smith@yourcompany.example', role: 'Preparer', title: 'GL Accountant', active: true },
  { id: 'u-klee', name: 'Kevin Lee', initials: 'KL', email: 'kevin.lee@yourcompany.example', role: 'Preparer', title: 'Revenue Accountant', active: true },
  { id: 'u-rchen', name: 'Rachel Chen', initials: 'RC', email: 'rachel.chen@yourcompany.example', role: 'Preparer', title: 'AR Accountant', active: true },
  { id: 'u-lnguyen', name: 'Linh Nguyen', initials: 'LN', email: 'linh.nguyen@yourcompany.example', role: 'Preparer', title: 'AP Accountant', active: true },
  { id: 'u-sokafor', name: 'Samuel Okafor', initials: 'SO', email: 'samuel.okafor@yourcompany.example', role: 'Preparer', title: 'Payroll', active: true },
  { id: 'u-dbrooks', name: 'Dana Brooks', initials: 'DB', email: 'dana.brooks@yourcompany.example', role: 'Preparer', title: 'FP&A', active: true },
  { id: 'u-pshah', name: 'Priya Shah', initials: 'PS', email: 'priya.shah@yourcompany.example', role: 'Preparer', title: 'Tax', active: true },
  { id: 'u-nford', name: 'Nora Ford', initials: 'NF', email: 'nora.ford@yourcompany.example', role: 'Preparer', title: 'Project Manager', active: true },
  { id: 'u-tmoore', name: 'Tom Moore', initials: 'TM', email: 'tom.moore@yourcompany.example', role: 'Preparer', title: 'Legal Counsel', active: true },
  { id: 'u-bevans', name: 'Beth Evans', initials: 'BE', email: 'beth.evans@auditfirm.example', role: 'Viewer', title: 'External Auditor', active: true },
];

/** Owner roles mapped to a person and a backup. */
export const ROLES: RoleAssignment[] = [
  { role: 'Controller', primaryId: 'u-apatel', backupId: 'u-hkim' },
  { role: 'CFO', primaryId: 'u-ewalker', backupId: 'u-apatel' },
  { role: 'Legal', primaryId: 'u-tmoore', backupId: 'u-apatel' },
  { role: 'Revenue Accountant', primaryId: 'u-klee', backupId: 'u-jsmith' },
  { role: 'PMs', primaryId: 'u-nford', backupId: 'u-klee' },
  { role: 'AR Accountant', primaryId: 'u-rchen', backupId: 'u-klee' },
  { role: 'AP Accountant', primaryId: 'u-lnguyen', backupId: 'u-jsmith' },
  { role: 'AP / AR Lead', primaryId: 'u-lnguyen', backupId: 'u-rchen' },
  { role: 'GL Accountant', primaryId: 'u-jsmith', backupId: 'u-mgarcia' },
  { role: 'Treasury', primaryId: 'u-mgarcia', backupId: 'u-jsmith' },
  { role: 'FA', primaryId: 'u-jsmith', backupId: 'u-mgarcia' },
  { role: 'Payroll', primaryId: 'u-sokafor', backupId: 'u-jsmith' },
  { role: 'FP&A', primaryId: 'u-dbrooks', backupId: 'u-apatel' },
  { role: 'Tax', primaryId: 'u-pshah', backupId: 'u-jsmith' },
];

/** Company holidays around the December 2026 close. */
export const HOLIDAYS: Holiday[] = [
  { date: '2026-11-26', name: 'Thanksgiving Day' },
  { date: '2026-12-25', name: 'Christmas Day' },
  { date: '2027-01-01', name: "New Year's Day" },
  { date: '2027-01-18', name: 'Martin Luther King Jr. Day' },
];

/**
 * Closes locked before this app, kept as summaries with their close packs.
 * October and November are not quarter-ends, so task 7.4 (5 steps) did not
 * apply; September is a quarter-end but not year-end, so 7.4.5 did not.
 */
export const ARCHIVED: ArchivedPeriod[] = [
  { id: 'p-2026-11', monthEnd: '2026-11-30', target: '2026-12-07', lockedOn: '2026-12-07', closeDays: 'D+5', steps: 195, total: 195 },
  { id: 'p-2026-10', monthEnd: '2026-10-31', target: '2026-11-06', lockedOn: '2026-11-09', closeDays: 'D+6', steps: 195, total: 195 },
  { id: 'p-2026-09', monthEnd: '2026-09-30', target: '2026-10-07', lockedOn: '2026-10-07', closeDays: 'D+5', steps: 199, total: 199 },
];
