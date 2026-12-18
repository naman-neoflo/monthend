import type { Account, AccountTag, Risk, StatementLine, TeamId } from '../model/types';

type Row = [code: string, name: string, company: string, kind: Account['kind'], line: StatementLine | null, team: TeamId, area: string, maker: string, checker: string, risk: Risk, kc: boolean, normal: 'debit' | 'credit', reconciled: boolean, tags?: AccountTag[]];

/**
 * Account-to-area mapping: each GL account linked to its team, maker,
 * checker, risk rating and key-control flag, and the statement line it
 * reports on. Memo accounts carry process tasks and never reach the TB.
 */
const ROWS: Row[] = [
  ['1010', 'Cash and cash equivalents', 'US-01', 'BS', 'cash', 'treasury', 'Treasury', 'dlee', 'nfischer', 'High', true, 'debit', true],
  ['1020', 'Cash, GBP operating account', 'US-01', 'BS', 'cash', 'treasury', 'Treasury', 'lgrant', 'nfischer', 'Medium', false, 'debit', true, ['fx']],
  ['1150', 'Contract assets (unbilled)', 'US-01', 'BS', 'contract-assets', 'revenue', 'Revenue', 'ohaddad', 'jpatel', 'Medium', false, 'debit', true],
  ['1200', 'Accounts receivable', 'US-01', 'BS', 'ar', 'ar', 'AR', 'kwright', 'jpatel', 'High', true, 'debit', true, ['ar']],
  ['1210', 'Allowance for credit losses', 'US-01', 'BS', 'ar', 'ar', 'AR', 'kwright', 'jpatel', 'Medium', false, 'credit', true, ['allowance']],
  ['1220', 'Customer credit balances', 'US-01', 'BS', 'ar', 'ar', 'AR', 'kwright', 'jpatel', 'Low', false, 'debit', true],
  ['1300', 'Inventories', 'US-01', 'BS', 'inventories', 'fa', 'Inventory', 'ichen', 'rgomez', 'Medium', true, 'debit', true, ['inventory']],
  ['1310', 'Inventory obsolescence reserve', 'US-01', 'BS', 'inventories', 'fa', 'Inventory', 'ichen', 'rgomez', 'Medium', false, 'credit', true, ['obsolescence']],
  ['1400', 'Prepaid expenses', 'US-01', 'BS', 'prepaid', 'gl', 'GL', 'pshah', 'rgomez', 'Medium', false, 'debit', true, ['prepaid']],
  ['1500', 'Property and equipment', 'US-01', 'BS', 'ppe', 'fa', 'Fixed assets', 'enovak', 'rgomez', 'Medium', false, 'debit', true],
  ['1550', 'Construction in progress', 'US-01', 'BS', 'ppe', 'fa', 'Fixed assets', 'enovak', 'rgomez', 'Medium', false, 'debit', false],
  ['1600', 'Operating lease right-of-use assets', 'US-01', 'BS', 'rou', 'fa', 'Fixed assets', 'htanaka', 'rgomez', 'Medium', false, 'debit', true],
  ['1700', 'Intangible assets', 'US-01', 'BS', 'intangibles', 'fa', 'Fixed assets', 'enovak', 'rgomez', 'Medium', false, 'debit', true],
  ['1750', 'Goodwill', 'US-01', 'BS', 'goodwill', 'fa', 'Fixed assets', 'enovak', 'rgomez', 'High', false, 'debit', true],
  ['1800', 'Other noncurrent assets', 'US-01', 'BS', 'other-nca', 'gl', 'GL', 'tbaker', 'rgomez', 'Low', false, 'debit', true],
  ['1850', 'Deferred tax assets', 'US-01', 'BS', 'dta', 'tax', 'Tax', 'sortiz', 'dkhoury', 'Medium', false, 'debit', true],
  ['1990', 'Clearing accounts', 'US-01', 'BS', 'other-nca', 'gl', 'GL', 'pshah', 'rgomez', 'Medium', false, 'debit', true, ['clearing']],
  ['1999', 'Suspense account', 'US-01', 'BS', 'other-nca', 'gl', 'GL', 'pshah', 'rgomez', 'High', false, 'debit', true, ['suspense']],
  ['2000', 'Accounts payable', 'US-01', 'BS', 'ap', 'ap', 'AP', 'lmorales', 'nfischer', 'High', true, 'credit', true],
  ['2050', 'Vendor debit balances', 'US-01', 'BS', 'ap', 'ap', 'AP', 'lmorales', 'nfischer', 'Low', false, 'credit', true],
  ['2100', 'Accrued expenses', 'US-01', 'BS', 'accrued', 'gl', 'GL', 'pshah', 'rgomez', 'High', true, 'credit', true, ['accrual']],
  ['2150', 'Accrued legal fees', 'US-01', 'BS', 'accrued', 'gl', 'GL', 'pshah', 'rgomez', 'Medium', false, 'credit', true, ['accrual']],
  ['2210', 'Payroll liabilities', 'US-01', 'BS', 'accrued', 'payroll', 'Payroll', 'hbrooks', 'dkhoury', 'Medium', false, 'credit', true, ['payroll']],
  ['2400', 'Deferred revenue', 'US-01', 'BS', 'deferred-rev', 'revenue', 'Revenue', 'jpatel', 'rgomez', 'High', true, 'credit', true, ['deferred-rev']],
  ['2450', 'Deferred revenue, noncurrent', 'US-01', 'BS', 'deferred-rev-nc', 'revenue', 'Revenue', 'jpatel', 'rgomez', 'Medium', false, 'credit', true],
  ['2500', 'Current portion of long-term debt', 'US-01', 'BS', 'debt-current', 'treasury', 'Treasury', 'dlee', 'nfischer', 'Medium', false, 'credit', true],
  ['2550', 'Long-term debt', 'US-01', 'BS', 'debt-lt', 'treasury', 'Treasury', 'lgrant', 'nfischer', 'High', false, 'credit', true, ['debt']],
  ['2600', 'Operating lease liabilities, current', 'US-01', 'BS', 'lease-current', 'fa', 'Fixed assets', 'htanaka', 'rgomez', 'Medium', false, 'credit', true],
  ['2650', 'Operating lease liabilities, noncurrent', 'US-01', 'BS', 'lease-nc', 'fa', 'Fixed assets', 'htanaka', 'rgomez', 'Medium', false, 'credit', true],
  ['2700', 'Income taxes payable', 'US-01', 'BS', 'accrued', 'tax', 'Tax', 'sortiz', 'dkhoury', 'High', true, 'credit', true],
  ['2800', 'Other noncurrent liabilities', 'US-01', 'BS', 'other-ncl', 'treasury', 'Treasury', 'lgrant', 'nfischer', 'Low', false, 'credit', true],
  ['3000', 'Common stock', 'US-01', 'BS', 'common-stock', 'gl', 'Equity', 'gkim', 'rgomez', 'Low', false, 'credit', true, ['equity']],
  ['3100', 'Additional paid-in capital', 'US-01', 'BS', 'apic', 'gl', 'Equity', 'gkim', 'rgomez', 'Medium', false, 'credit', true, ['equity']],
  ['3200', 'Retained earnings', 'US-01', 'BS', 'retained-earnings', 'gl', 'Equity', 'gkim', 'rgomez', 'Medium', false, 'credit', true, ['equity']],
  ['4000', 'Subscription revenue', 'US-01', 'PL', 'rev-subscription', 'revenue', 'Revenue', 'jpatel', 'rgomez', 'High', true, 'credit', true, ['revenue']],
  ['4100', 'Professional services revenue', 'US-01', 'PL', 'rev-services', 'revenue', 'Revenue', 'ohaddad', 'jpatel', 'Medium', false, 'credit', true, ['revenue']],
  ['5000', 'Cost of subscription revenue', 'US-01', 'PL', 'cor-subscription', 'fa', 'Inventory', 'ichen', 'rgomez', 'Medium', false, 'debit', true],
  ['5100', 'Cost of professional services', 'US-01', 'PL', 'cor-services', 'gl', 'GL', 'tbaker', 'rgomez', 'Low', false, 'debit', true],
  ['6000', 'Research and development', 'US-01', 'PL', 'rnd', 'gl', 'GL', 'tbaker', 'rgomez', 'Low', false, 'debit', true],
  ['6100', 'General and administrative', 'US-01', 'PL', 'gna', 'gl', 'GL', 'tbaker', 'rgomez', 'Low', false, 'debit', true],
  ['6110', 'Rent expense, Dallas office', 'US-01', 'PL', 'gna', 'gl', 'GL', 'pshah', 'rgomez', 'Low', false, 'debit', true, ['recurring']],
  ['6200', 'Sales and marketing', 'US-01', 'PL', 'snm', 'revenue', 'Revenue', 'ohaddad', 'jpatel', 'Low', false, 'debit', true],
  ['6400', 'Professional fees', 'US-01', 'PL', 'gna', 'gl', 'GL', 'pshah', 'rgomez', 'Low', false, 'debit', true, ['recurring']],
  ['6450', 'Software subscriptions', 'US-01', 'PL', 'gna', 'fr', 'Financial reporting', 'rcole', 'ewu', 'Low', false, 'debit', true],
  ['7000', 'Interest expense', 'US-01', 'PL', 'interest', 'treasury', 'Treasury', 'lgrant', 'nfischer', 'Low', false, 'debit', true],
  ['7100', 'Other income (expense), net', 'US-01', 'PL', 'other-income', 'treasury', 'Treasury', 'lgrant', 'nfischer', 'Low', false, 'debit', true],
  ['8000', 'Provision for income taxes', 'US-01', 'PL', 'tax-provision', 'tax', 'Tax', 'sortiz', 'dkhoury', 'High', true, 'debit', true],
  ['9000', 'Close management', 'US-01', 'Memo', null, 'fr', 'Financial reporting', 'rcole', 'ewu', 'Medium', false, 'debit', true],
  ['9100', 'Financial statements and analysis', 'US-01', 'Memo', null, 'fr', 'Financial reporting', 'rcole', 'ewu', 'High', true, 'debit', true],
  ['9200', 'Internal controls', 'US-01', 'Memo', null, 'fr', 'Internal controls', 'ogrant', 'ewu', 'High', true, 'debit', true],
  ['9300', 'Legal matters', 'US-01', 'Memo', null, 'fr', 'Legal', 'rcole', 'ewu', 'High', true, 'debit', true],
];

export const ACCOUNTS: Account[] = ROWS.map(([code, name, company, kind, line, team, area, makerId, checkerId, risk, keyControl, normal, reconciled, tags]) => ({
  code,
  name,
  company,
  kind,
  line,
  team,
  area,
  makerId,
  checkerId,
  risk,
  keyControl,
  normal,
  reconciled,
  tags,
}));

/** The new account in November: on the TB, mapped by default to G&A, flagged for confirmation. */
export const NEW_ACCOUNT_CODES = ['6450'];

/**
 * November 2026 TB v1 (pulled Dec 1, 9:02 AM), signed: debit positive,
 * credit negative. P&L accounts are year to date. In whole dollars.
 */
export const NOV_TB: Record<string, number> = {
  '1010': 8_262_000,
  '1020': 835_000,
  '1150': 1_140_000,
  '1200': 6_638_000,
  '1210': -312_000,
  '1220': -42_000,
  '1300': 2_455_000,
  '1310': -140_000,
  '1400': 986_000,
  '1500': 4_445_000,
  '1550': 175_000,
  '1600': 2_180_000,
  '1700': 1_350_000,
  '1750': 3_200_000,
  '1800': 274_350,
  '1850': 410_000,
  '1990': 0,
  '1999': 12_450,
  '2000': -3_120_300,
  '2050': 15_300,
  '2100': -2_180_000,
  '2150': -45_000,
  '2210': -140_000,
  '2400': -4_720_000,
  '2450': -820_000,
  '2500': -500_000,
  '2550': -6_000_000,
  '2600': -410_000,
  '2650': -1_890_000,
  '2700': -45_000,
  '2800': -240_000,
  '3000': -12_000,
  '3100': -9_850_000,
  '3200': 1_547_200,
  '4000': -73_930_000,
  '4100': -9_324_000,
  '5000': 15_478_000,
  '5100': 6_244_000,
  '6000': 20_220_000,
  '6100': 10_908_000,
  '6110': 444_000,
  '6200': 22_772_000,
  '6400': 2_180_000,
  '6450': 12_000,
  '7000': 410_000,
  '7100': 35_000,
  '8000': 1_092_000,
};

/** October 2026 closing TB (locked), same sign convention; P&L year to date. */
export const OCT_TB: Record<string, number> = {
  '1010': 7_155_000,
  '1020': 750_000,
  '1150': 1_020_000,
  '1200': 6_260_000,
  '1210': -298_000,
  '1220': -2_000,
  '1300': 2_500_000,
  '1310': -90_000,
  '1400': 1_042_000,
  '1500': 4_655_000,
  '1550': 0,
  '1600': 2_215_000,
  '1700': 1_375_000,
  '1750': 3_200_000,
  '1800': 290_000,
  '1850': 405_000,
  '1990': 0,
  '1999': 0,
  '2000': -2_980_000,
  '2050': 0,
  '2100': -2_075_000,
  '2150': -45_000,
  '2210': -125_000,
  '2400': -4_512_000,
  '2450': -790_000,
  '2500': -500_000,
  '2550': -6_050_000,
  '2600': -405_000,
  '2650': -1_925_000,
  '2700': -50_000,
  '2800': -236_000,
  '3000': -12_000,
  '3100': -9_790_000,
  '3200': 1_524_000,
  '4000': -65_800_000,
  '4100': -8_404_000,
  '5000': 13_848_000,
  '5100': 5_634_000,
  '6000': 18_240_000,
  '6100': 9_832_000,
  '6110': 426_000,
  '6200': 20_532_000,
  '6400': 1_966_000,
  '6450': 0,
  '7000': 372_000,
  '7100': 57_000,
  '8000': 791_000,
};

/** October's month activity for P&L accounts (September YTD is archived). */
export const OCT_MONTH: Record<string, number> = {
  '4000': -6_890_000,
  '4100': -880_000,
  '5000': 1_450_000,
  '5100': 590_000,
  '6000': 1_910_000,
  '6100': 1_042_000,
  '6110': 42_000,
  '6200': 2_150_000,
  '6400': 196_000,
  '6450': 0,
  '7000': 39_000,
  '7100': 6_000,
  '8000': 83_000,
};

/** Month-end balances for the last months, oldest first (from the 13 months of TBs), where the rules need them. */
export const HISTORY: Record<string, number[]> = {
  '2150': [-45_000, -45_000, -45_000, -45_000],
  '2100': [-1_960_000, -2_010_000, -2_075_000, -2_180_000],
  '1400': [1_105_000, 1_080_000, 1_042_000, 986_000],
  '6110': [42_000, 42_000, 42_000, 18_000],
};

/** November budget for P&L accounts (month amounts, signed). */
export const BUDGET: Record<string, number> = {
  '4000': -7_900_000,
  '4100': -900_000,
  '6110': 42_000,
  '6400': 200_000,
};

/** Items left open in October, carried into November's checks. */
export const OPEN_ITEMS: { account: string; text: string; ownerId: string }[] = [
  { account: '2700', text: 'October provision true-up question still open', ownerId: 'sortiz' },
];

/** The ERP extract has 1,284 accounts; the close reads the mapped ones above. */
export const ERP_ACCOUNT_COUNT = 1_284;
