# Pariksha

Syllabus to a published result, inside one school workspace.

A teacher drafts a paper from the school’s question bank. The draft is checked for marks, options, and an answer key. An examination controller approves it, which freezes the question versions, then opens it for the class. Students sit it on a server-side clock. Written answers can receive a suggestion; a person confirms the official mark before results are published.

This slice is the examination path for many schools on one platform. It is not a full school ERP.

## What you can do

- **Superadmin** creates a school, then activates, suspends, or archives it. The platform list shows counts, not student scripts.
- **School admin** adds the academic year, classes, subjects, teachers, and students, and can deactivate an account. Setup is allowed while a school is pending. An exam can open only after the school is active.
- **Teacher** keeps a question bank, generates a draft, edits or replaces questions, and sends it for review. The marking queue shows suggestions separately from the official mark.
- **Examination controller** returns, approves, opens, closes, or cancels a paper, and publishes results only when every submitted script has a confirmed mark.
- **Student** starts an exam, and answers save on the server. After submit, the script is locked. Official results, and the answer key if the school allows it, appear only after publish.

A suggestion is never the official mark. Objective items that match the answer key can be confirmed automatically because the comparison is exact.

## Not in this release

Viva, practicals, a code runner, the parent portal, billing, invigilator and auditor desks, Hindi paper generation, and emailed invitations. An admin sets a password and shares it directly. Those desks that exist only as roles land on a short “not in the pilot” page.

## Run it

You need Node 22 and PostgreSQL 16. Create a database and a role that can use it, then:

```bash
cp .env.example .env
npm install
npm run db:reset
npm run dev
```

`db:reset` recreates the schema and loads two schools, Riverside and Greenfield. The app listens on [http://127.0.0.1:43123](http://127.0.0.1:43123).

Every seeded account uses the password `Pariksha#2026`. The sign-in page lists them while `DEMO_ACCOUNTS=true`. Set `DEMO_ACCOUNTS=false` to hide that list.

| Person | Email | Role |
| --- | --- | --- |
| Isha Varghese | isha.varghese@pariksha.test | Superadmin |
| Rohan Deshpande | rohan.deshpande@pariksha.test | School admin, Riverside |
| Kavita Menon | kavita.menon@pariksha.test | Examination controller, Riverside |
| Meera Iyer | meera.iyer@pariksha.test | Teacher, Riverside |
| Aarav Shah | aarav.shah@pariksha.test | Student, Riverside |
| Fatima Rahman | fatima.rahman@pariksha.test | School admin, Greenfield |
| Joseph Mathew | joseph.mathew@pariksha.test | Teacher, Greenfield |
| Diya Nair | diya.nair@pariksha.test | Student, Greenfield |

Riverside already has a live Motion unit test, a Motion checkpoint waiting for one written mark, and a Polynomials paper in review. Greenfield has a draft science paper. The two schools cannot see each other’s papers.

## Tests

```bash
npm test
```

Tests use the `pariksha_test` database from `vitest.config.ts`, not the database in `.env`. They cover paper validation, mark caps, and a cross-school exam that must stay invisible.

## How a paper moves

Draft, then in review, then approved. Approval freezes the question versions. Opening the exam creates an attempt for each student currently in the class. Closing it submits anyone still writing and grades the scripts. Publishing is allowed only when the exam is closed, nobody is still writing, and no submitted script is left as a suggestion. Cancelling is only possible before the exam is live.

Times in the product are shown in Asia/Kolkata.
