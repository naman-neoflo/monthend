# Month End Closure

A US GAAP month-end close app for Your Company Inc.: 8 phases, 54 tasks, 200 process steps and 28 balance sheet accounts. It is an Atoms prototype with no backend. All data is held in React state, seeded with the December 2026 close as of Tue, Jan 5, 2027 (Day D+2). A reload resets the demo.

## Run

```bash
npm install
npm run dev
```

Open the URL Vite prints and sign in. Any demo user works: Anita Patel (Controller) sees everything.

## Screens

| Route | Screen |
| --- | --- |
| `/sign-in` | Email and password, or simulated Microsoft / Google SSO, as a demo user |
| `/` | Close dashboard: KPIs, close timeline, progress by phase, overdue, due today |
| `/checklist` | Every task by phase, with filters (`?mine=1`, `?overdue=1`, `?due=YYYY-MM-DD`) and steps inline |
| `/checklist/:ref` | Task detail: steps, workpaper notes, preparer and reviewer sign-off, evidence, @mention comments, reassign |
| `/reconciliations` | BS reconciliations: support balance, difference against the threshold, sign-offs, TB import (CSV/xlsx), tracker export |
| `/setup` | Close inputs, holidays, two-month close window, due dates by close day, role owners, start next close |
| `/setup/template` | Checklist template editor (tasks and steps), optionally applied to the open period |
| `/archive` | Lock readiness, lock and unlock, close packs (.zip), append-only audit log with CSV export |

## Rules the model enforces

- Due date = WORKDAY(month-end, close day, holidays). Task status rolls up from its steps.
- A step is overdue when it is not Complete or N/A and the as-of date is past its due date. N/A needs a reason.
- Reviewer ≠ preparer, on steps, tasks and reconciliations. A refused attempt is written to the audit log.
- An account is Reconciled when |GL − support| ≤ the threshold and both preparer and reviewer have signed.
- A period locks only when every step is Complete or N/A, every account is reconciled and the CFO has signed 6.6. A locked period refuses edits (logged). Only the Controller can unlock it, and must give a reason.
- The next close starts only from a locked period. Task 7.4 runs at quarter-end and step 7.4.5 at year-end.

## Real vs mock

Real in the browser: every rule above, the Excel workbook (4 sheets), the audit CSV, the close pack zip, TB import from CSV or .xlsx, and uploaded evidence files (kept in memory and included in the close pack).

Mock: sign-in and SSO (no identity provider), notifications (shown in the bell only, no email), the seeded sample evidence (listed, but with no file content), and Export dashboard (prints to PDF from the browser).

Business rules live in `src/features/closure/model/`, sample data in `src/features/closure/mocks/`.
