import type { Company, Holiday, Team, User } from '../model/types';

/** Sample people (all made up). 31 are in the close; IT and the three external users are not. */
export const USERS: User[] = [
  { id: 'mchen', name: 'Maria Chen', initials: 'MC', email: 'maria.chen@company.example', title: 'Controller', role: 'Controller', teams: ['fr', 'revenue', 'payroll', 'intercompany', 'tax'], checklistRole: 'Approver, locks period', backupId: 'rgomez', active: true, inClose: true },
  { id: 'dross', name: 'David Ross', initials: 'DR', email: 'david.ross@company.example', title: 'CFO', role: 'CFO', teams: ['fr'], checklistRole: 'Final approval', backupId: 'mchen', active: true, inClose: true },
  { id: 'rgomez', name: 'Rahul Gomez', initials: 'RG', email: 'rahul.gomez@company.example', title: 'Senior accountant', role: 'Senior accountant', teams: ['gl', 'ap', 'treasury', 'fa'], checklistRole: 'Checker', backupId: 'nfischer', active: true, inClose: true },
  { id: 'pshah', name: 'Priya Shah', initials: 'PS', email: 'priya.shah@company.example', title: 'GL accountant', role: 'Staff accountant', teams: ['gl'], checklistRole: 'Maker', backupId: 'tbaker', active: true, inClose: true },
  { id: 'jpatel', name: 'Jasmine Patel', initials: 'JP', email: 'jasmine.patel@company.example', title: 'Revenue manager', role: 'Senior accountant', teams: ['revenue', 'ar'], checklistRole: 'Maker (revenue), checker (AR)', backupId: 'ohaddad', active: true, inClose: true },
  { id: 'kwright', name: 'Kevin Wright', initials: 'KW', email: 'kevin.wright@company.example', title: 'AR accountant', role: 'Staff accountant', teams: ['ar'], checklistRole: 'Maker', backupId: 'zpark', active: true, inClose: true },
  { id: 'lmorales', name: 'Lina Morales', initials: 'LM', email: 'lina.morales@company.example', title: 'AP accountant', role: 'Staff accountant', teams: ['ap'], checklistRole: 'Maker', backupId: 'bcarter', active: true, inClose: true },
  { id: 'hbrooks', name: 'Hannah Brooks', initials: 'HB', email: 'hannah.brooks@company.example', title: 'Payroll accountant', role: 'Staff accountant', teams: ['payroll'], checklistRole: 'Maker', backupId: 'npetrova', active: true, inClose: true },
  { id: 'dlee', name: 'Daniel Lee', initials: 'DL', email: 'daniel.lee@company.example', title: 'Treasury accountant', role: 'Staff accountant', teams: ['treasury'], checklistRole: 'Maker', backupId: 'lgrant', active: true, inClose: true },
  { id: 'akumar', name: 'Arjun Kumar', initials: 'AK', email: 'arjun.kumar@company.example', title: 'Intercompany accountant', role: 'Staff accountant', teams: ['intercompany'], checklistRole: 'Maker', backupId: 'abello', active: true, inClose: true },
  { id: 'sortiz', name: 'Sam Ortiz', initials: 'SO', email: 'sam.ortiz@company.example', title: 'Tax accountant', role: 'Staff accountant', teams: ['tax'], checklistRole: 'Maker', backupId: 'mrossi', active: true, inClose: true },
  { id: 'enovak', name: 'Emma Novak', initials: 'EN', email: 'emma.novak@company.example', title: 'Fixed asset accountant', role: 'Staff accountant', teams: ['fa'], checklistRole: 'Maker', backupId: 'htanaka', active: true, inClose: true },
  { id: 'tbaker', name: 'Tom Baker', initials: 'TB', email: 'tom.baker@company.example', title: 'GL accountant', role: 'Staff accountant', teams: ['gl'], checklistRole: 'Maker', backupId: 'pshah', active: true, inClose: true },
  { id: 'gkim', name: 'Grace Kim', initials: 'GK', email: 'grace.kim@company.example', title: 'Equity accountant', role: 'Staff accountant', teams: ['gl'], checklistRole: 'Maker', backupId: 'tbaker', active: true, inClose: true },
  { id: 'ohaddad', name: 'Omar Haddad', initials: 'OH', email: 'omar.haddad@company.example', title: 'Revenue accountant', role: 'Staff accountant', teams: ['revenue'], checklistRole: 'Maker', backupId: 'jpatel', active: true, inClose: true },
  { id: 'cmartin', name: 'Chloe Martin', initials: 'CM', email: 'chloe.martin@company.example', title: 'Billing specialist', role: 'Staff accountant', teams: ['ar'], checklistRole: 'Maker', backupId: 'kwright', active: true, inClose: true },
  { id: 'zpark', name: 'Zoe Park', initials: 'ZP', email: 'zoe.park@company.example', title: 'Collections specialist', role: 'Staff accountant', teams: ['ar'], checklistRole: 'Maker', backupId: 'kwright', active: true, inClose: true },
  { id: 'bcarter', name: 'Ben Carter', initials: 'BC', email: 'ben.carter@company.example', title: 'AP accountant', role: 'Staff accountant', teams: ['ap'], checklistRole: 'Maker', backupId: 'lmorales', active: true, inClose: true },
  { id: 'npetrova', name: 'Nina Petrova', initials: 'NP', email: 'nina.petrova@company.example', title: 'Payroll specialist', role: 'Staff accountant', teams: ['payroll'], checklistRole: 'Maker', backupId: 'hbrooks', active: true, inClose: true },
  { id: 'smurphy', name: 'Sean Murphy', initials: 'SM', email: 'sean.murphy@company.example', title: 'HR accountant', role: 'Staff accountant', teams: ['payroll'], checklistRole: 'Maker', backupId: 'hbrooks', active: true, inClose: true },
  { id: 'lgrant', name: 'Leo Grant', initials: 'LG', email: 'leo.grant@company.example', title: 'Treasury analyst', role: 'Staff accountant', teams: ['treasury'], checklistRole: 'Maker', backupId: 'dlee', active: true, inClose: true },
  { id: 'abello', name: 'Aisha Bello', initials: 'AB', email: 'aisha.bello@company.example', title: 'Consolidation accountant', role: 'Staff accountant', teams: ['intercompany'], checklistRole: 'Maker', backupId: 'akumar', active: true, inClose: true },
  { id: 'mrossi', name: 'Marco Rossi', initials: 'MR', email: 'marco.rossi@company.example', title: 'Tax accountant', role: 'Staff accountant', teams: ['tax'], checklistRole: 'Maker', backupId: 'sortiz', active: true, inClose: true },
  { id: 'ichen', name: 'Ivy Chen', initials: 'IC', email: 'ivy.chen@company.example', title: 'Inventory and cost accountant', role: 'Staff accountant', teams: ['fa'], checklistRole: 'Maker', backupId: 'enovak', active: true, inClose: true },
  { id: 'htanaka', name: 'Hiro Tanaka', initials: 'HT', email: 'hiro.tanaka@company.example', title: 'Lease accountant', role: 'Staff accountant', teams: ['fa'], checklistRole: 'Maker', backupId: 'enovak', active: true, inClose: true },
  { id: 'rcole', name: 'Ryan Cole', initials: 'RC', email: 'ryan.cole@company.example', title: 'Financial reporting accountant', role: 'Staff accountant', teams: ['fr'], checklistRole: 'Maker', backupId: 'mchen', active: true, inClose: true },
  { id: 'salvarez', name: 'Sofia Alvarez', initials: 'SA', email: 'sofia.alvarez@company.example', title: 'FP&A analyst', role: 'FP&A', teams: ['fr'], checklistRole: 'Maker (flux, budget vs actual)', backupId: 'ewu', active: true, inClose: true },
  { id: 'ewu', name: 'Ethan Wu', initials: 'EW', email: 'ethan.wu@company.example', title: 'FP&A manager', role: 'Senior accountant', teams: ['fr'], checklistRole: 'Checker', backupId: 'mchen', active: true, inClose: true },
  { id: 'ogrant', name: 'Olivia Grant', initials: 'OG', email: 'olivia.grant@company.example', title: 'Internal audit / SOX lead', role: 'Internal audit', teams: ['fr'], checklistRole: 'Read-only; prepares SOX-01', backupId: 'mchen', active: true, inClose: true },
  { id: 'nfischer', name: 'Noah Fischer', initials: 'NF', email: 'noah.fischer@company.example', title: 'Senior accountant', role: 'Senior accountant', teams: ['treasury', 'ap', 'fa'], checklistRole: 'Checker', backupId: 'rgomez', active: true, inClose: true },
  { id: 'dkhoury', name: 'Dina Khoury', initials: 'DK', email: 'dina.khoury@company.example', title: 'Senior accountant', role: 'Senior accountant', teams: ['tax', 'intercompany'], checklistRole: 'Checker', backupId: 'mchen', active: true, inClose: true },
  { id: 'mtorres', name: 'Mia Torres', initials: 'MT', email: 'mia.torres@company.example', title: 'ERP administrator', role: 'ERP / IT', teams: [], checklistRole: 'System administration; no prepare or approve rights', active: true, inClose: false },
  { id: 'aromero', name: 'Alex Romero', initials: 'AR', email: 'alex.romero@taxadvisers.example', title: 'Tax consultant', role: 'External', teams: [], checklistRole: 'Shared items only', active: true, inClose: false },
  { id: 'hlambert', name: 'Hugo Lambert', initials: 'HL', email: 'hugo.lambert@auditfirm.example', title: 'External auditor', role: 'External', teams: [], checklistRole: 'Shared items only', active: true, inClose: false },
  { id: 'klin', name: 'Kate Lin', initials: 'KL', email: 'kate.lin@lawfirm.example', title: 'Legal consultant', role: 'External', teams: [], checklistRole: 'Shared items only', active: true, inClose: false },
];

export const TEAMS: Team[] = [
  { id: 'revenue', name: 'Revenue', ownerId: 'jpatel', managerId: 'jpatel', areas: ['Revenue'] },
  { id: 'ar', name: 'AR', ownerId: 'kwright', managerId: 'jpatel', areas: ['AR'] },
  { id: 'ap', name: 'AP', ownerId: 'lmorales', managerId: 'rgomez', areas: ['AP'] },
  { id: 'payroll', name: 'Payroll', ownerId: 'hbrooks', managerId: 'mchen', areas: ['Payroll'] },
  { id: 'treasury', name: 'Treasury', ownerId: 'dlee', managerId: 'nfischer', areas: ['Treasury'] },
  { id: 'intercompany', name: 'Intercompany', ownerId: 'akumar', managerId: 'dkhoury', areas: ['Intercompany'] },
  { id: 'tax', name: 'Tax', ownerId: 'sortiz', managerId: 'dkhoury', areas: ['Tax'] },
  { id: 'gl', name: 'GL', ownerId: 'rgomez', managerId: 'rgomez', areas: ['GL', 'Equity'] },
  { id: 'fa', name: 'Fixed assets', ownerId: 'enovak', managerId: 'rgomez', areas: ['Fixed assets', 'Inventory'] },
  { id: 'fr', name: 'Fin. reporting', ownerId: 'mchen', managerId: 'ewu', areas: ['Financial reporting', 'FP&A', 'Legal', 'Internal controls'] },
];

export const COMPANIES: Company[] = [
  { code: 'US-01', name: 'Parent', country: 'United States', currency: 'USD', inClose: true, inventory: true },
  { code: 'US-02', name: 'Services', country: 'United States', currency: 'USD', inClose: true, inventory: false },
  { code: 'CA-01', name: 'Canada', country: 'Canada', currency: 'CAD', inClose: true, inventory: false, materiality: 100_000 },
  { code: 'UK-02', name: 'United Kingdom', country: 'United Kingdom', currency: 'GBP', inClose: true, inventory: false },
];

export const HOLIDAYS: Holiday[] = [
  { date: '2026-11-26', name: 'Thanksgiving Day', companies: [] },
  { date: '2026-11-27', name: 'Day after Thanksgiving', companies: [] },
  { date: '2026-12-25', name: 'Christmas Day', companies: [] },
  { date: '2027-01-01', name: "New Year's Day", companies: [] },
];
