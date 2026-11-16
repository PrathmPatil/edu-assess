# Pariksha testing document

This is the test guide for the examination workspace. It says how to run the automated suite, which accounts to use, and the manual checks for a paper, a person, and a sitting.

Use it against a freshly seeded database unless a case says otherwise. A school that has already been used will not match the seed: people may have been deactivated or removed, and extra students may exist. `npm run db:reset` restores Riverside Public School and Greenfield Academy.

Times in the product are shown in Asia/Kolkata.

## How to run

You need Node 22 and PostgreSQL 16.

```bash
cp .env.example .env
npm install
npm run db:reset
npm run dev
```

The app listens on http://127.0.0.1:43123.

Automated tests use the `pariksha_test` database from `vitest.config.ts`. They do not use the database in `.env`.

```bash
npm test
```

Also useful before a release:

```bash
npm run typecheck
npm run lint
```

## Seeded accounts

Every seeded account uses the `SEED_PASSWORD` from the environment. The sign-in page lists the emails only while `DEMO_ACCOUNTS=true`, and it never shows the password.

| Person | Email | Role | School |
| --- | --- | --- | --- |
| Isha Varghese | isha.varghese@pariksha.test | Superadmin | Platform |
| Rohan Deshpande | rohan.deshpande@pariksha.test | School admin | Riverside |
| Kavita Menon | kavita.menon@pariksha.test | Examination controller | Riverside |
| Meera Iyer | meera.iyer@pariksha.test | Teacher | Riverside |
| Aarav Shah | aarav.shah@pariksha.test | Student, Class 10 A | Riverside |
| Neelam Shah | neelam.shah@pariksha.test | Parent of Aarav | Riverside |
| Sana Qureshi | sana.qureshi@pariksha.test | Invigilator | Riverside |
| Fatima Rahman | fatima.rahman@pariksha.test | School admin | Greenfield |
| Leela Thomas | leela.thomas@pariksha.test | Examination controller | Greenfield |
| Joseph Mathew | joseph.mathew@pariksha.test | Teacher | Greenfield |
| Diya Nair | diya.nair@pariksha.test | Student, Class 8 B, roll 7 | Greenfield |
| Arjun Menon | arjun.menon@pariksha.test | Student, Class 8 B, roll 12 | Greenfield |
| Meher Khan | meher.khan@pariksha.test | Student, Class 8 B, roll 18 | Greenfield |
| Kabir Das | kabir.das@pariksha.test | Student, Class 8 B, roll 21 | Greenfield |

On a fresh seed, Riverside has viva, practicals, and the parent portal on. It has a live Motion unit test, a Motion checkpoint waiting for one written mark, a Polynomials paper in review, and Programming Language drafts for Class 9 A and Class 10 A. Greenfield has those three features off, four students in Class 8 B, and a science practice paper approved and scheduled for 1 June 2027, 9:00–10:00.

## What the automated suite covers

| File | What a failure here means |
| --- | --- |
| `tests/papers.test.ts` | A paper was accepted with bad marks, options, or an answer key, or a controller step did not hold. |
| `tests/release.test.ts` | A paper became visible to a student before it should, or publish ran before marks were confirmed. |
| `tests/notifications.test.ts` | The wrong person was notified, a student opened a draft or in-review paper, or a notice could be read by someone else. |
| `tests/results-release.test.ts` | A published result leaked another student’s marks, included an answer key, or skipped the person who should receive it. |
| `tests/coding.test.ts` | The programming workspace opened for a draft, or practice stopped being editable after the timer or a practice submit. |
| `tests/programming.test.ts` | A programming paper was not built from the stored beginner programs. |
| `tests/sitting.test.ts` | Starting, saving, or submitting an attempt did not follow the sitting rules. |
| `tests/isolation.test.ts` | One school could see another school’s exam. |
| `tests/schools.test.ts` | Creating or changing a school did not stay on the platform side. |
| `tests/projects.test.ts` | A class project file or chat leaked across the class. |
| `tests/lab.test.ts` | A practical or viva step did not keep the student’s work. |
| `tests/access-log.test.ts` | A sign-in or API call was missing from the activity log, or a password was written there. |

A green `npm test` does not replace the manual checks below. The suite does not click the People table.

## How to record a manual run

For each case, note the date in Asia/Kolkata, the account, the case id, pass or fail, and what you saw if it failed. Do not write passwords into the notes. Reset the database before a full run. Cases that add or delete a person should use a new email such as `trial.person@pariksha.test`, not a seeded account, and should remove that person before the run ends.

## Sign-in

| Id | Steps | Expected |
| --- | --- | --- |
| S1 | Open `/login`. Sign in as Rohan with the seeded password. | The school setup home opens. The header shows Rohan Deshpande, School admin, Riverside Public School. |
| S2 | Sign out. Sign in as Aarav. | Assessments opens. Riverside papers for other classes are not listed. |
| S3 | Sign in with a wrong password. | The message is that the email or password is incorrect. The activity log does not contain the password. |
| S4 | Sign in as an email that is not an account. | The same incorrect message. No account is created. |

## People

Sign in as Rohan. Open People.

| Id | Steps | Expected |
| --- | --- | --- |
| P1 | Look at the table with Role set to All. | Columns are Name, Email, Role, Class, Roll, Status, Update, Delete. There is no separate Account column. Filtered rows are a table, not cards. |
| P2 | Set Role to Student. Clear it. Type part of an email. Use Active and Deactivated. Use Clear filters. | The row count matches what is on screen. Clear filters shows the full list again. |
| P3 | On a narrow window, scroll the table sideways. | Text does not overlap. Update, the status switch, and Delete can be reached. |
| P4 | Add a person: Teacher, name Trial Person, email `trial.person@pariksha.test`, password equal to `SEED_PASSWORD`. | The people list shows them as Active, with a class and roll of —. |
| P5 | Update that person: change the name, leave the password blank, save. | The new name is in the table. The old password still signs in. The role filter you had selected is still selected. |
| P6 | Update a student: change the roll to a number already used in that class. | The save is refused and the roll stays as it was. |
| P7 | Update a student: move them to another class with a free roll. | The table shows the new class and roll. They have one class for the year, not two. |
| P8 | Turn the status switch off for Trial Person. | There is no extra confirmation. The switch is off and the word is Deactivated. Signing in as Trial Person says the account is deactivated. |
| P9 | Turn the switch on again. | The switch is on and the word is Active. Trial Person can sign in. |
| P10 | Click Rohan’s own switch. | It stays on. Rohan is still signed in. |
| P11 | Delete Trial Person and confirm. | The dialog says they will be removed and that this cannot be undone. After confirming, the row is gone. That email cannot sign in. |
| P12 | Open Delete for a seeded person and choose Cancel. | The row is still there and the person can still sign in if they were active. |
| P13 | Sign in as a principal, if one exists, or confirm Rohan’s own row. | A person who is not a school admin sees the table without Update, the switch, or Delete. Rohan’s own row has Update, and a dash for Delete. His switch does not turn off. |

Do not delete Meera, Kavita, Aarav, or Rohan during a routine run. Deleting a teacher keeps the papers they created and moves those papers to the admin who deleted them. Deleting a student removes that student’s sittings.

## Academics and enrolment

| Id | Steps | Expected |
| --- | --- | --- |
| A1 | As Rohan, open Academics. | The year, classes, and subjects for Riverside are listed. The enrolment note says a new student is added under People. |
| A2 | Enrol an existing student who is already in a class for this year into a second class. | The save is refused. One class per student per year. |

## Paper, from draft to result

Use Riverside. Meera drafts. Kavita controls. Aarav is in Class 10 A, so use a Class 10 A paper when checking what a student sees.

| Id | Steps | Expected |
| --- | --- | --- |
| E1 | As Meera, generate a paper and leave it as a draft. As Aarav, open Assessments and also open the draft’s address directly. | The draft is not listed. The direct address says that page is not in this workspace. |
| E2 | As Meera, submit the paper. As Kavita, open Notifications and the exam board. | Kavita has a notice that a paper is waiting. The paper is in review. Aarav still cannot open it. |
| E3 | As Kavita, send the paper back to the teacher. | Meera is notified. The paper is a draft again. Students still cannot open it. |
| E4 | Submit again. As Kavita, approve. | The question versions are frozen. Meera is notified. Aarav still cannot open it until it is scheduled or opened. |
| E5 | Schedule it for a time in the future, in Asia/Kolkata. | Meera and the students in that class are notified. Aarav sees it as not open yet, with the open time. He cannot start it. A student in another class is not notified and does not see it. |
| E6 | Open a paper now. | Students in the class can start it. Students outside the class cannot. An attempt exists for each student who was in the class when it opened. |
| E7 | As Aarav, start, answer, leave the page, and come back. | Saved answers are still there. The clock is the server’s clock. |
| E8 | As Kavita, close the paper. | Anyone still writing is submitted. Aarav cannot continue writing. |
| E9 | Publish while a submitted written answer is still only a suggestion. | Publish is refused. |
| E10 | Confirm the remaining marks, then publish. | Students see the result. The answer key is shown only if Riverside’s setting allows it. Neelam sees Aarav’s marks and does not see the key. |
| E11 | On an approved paper that is not yet live, cancel it and confirm. | Students are notified that it will not be held. It cannot be sat. |
| E12 | On a live paper, look for cancel. | Cancel is not in the open or schedule step. A live paper is closed, not cancelled. |

## Programming

| Id | Steps | Expected |
| --- | --- | --- |
| C1 | As Meera, open Programming. | Questions are titles. Opening a title shows the prompt, examples, cases, and sample. |
| C2 | As Aarav, open a programming draft by its address before it is live. | The page is not in this workspace. |
| C3 | On a practice paper, let the timer reach zero, then type again. Submit, then type again. | The editor stays editable. An official exam locks after submit. |
| C4 | Run Python or JavaScript in the browser. Save TypeScript or Java. | Python and JavaScript run in the browser. The other language is saved. The server does not run it. |

## Sitting and invigilation

| Id | Steps | Expected |
| --- | --- | --- |
| V1 | Open a paper with camera required. As Aarav, start it. | The camera is checked before the clock starts. During the paper the preview is hidden. |
| V2 | As Sana, open the sitting desk for that paper. | She sees who has started, who has submitted, and the sitting checks. She does not see the paper or the answer key. |

## Notices

| Id | Steps | Expected |
| --- | --- | --- |
| N1 | After E2, sign in as Aarav, Meera, and Kavita. | Each list shows only that person’s notices. Aarav does not see “paper submitted for approval”. |
| N2 | Open one notice. | It is marked read and the link goes to the page for that person’s role. |
| N3 | Copy a notice address from one user and open it while signed in as another. | It does not open. |

## Two schools

| Id | Steps | Expected |
| --- | --- | --- |
| I1 | As Aarav, try to open a Greenfield paper address. | The page is not in this workspace. |
| I2 | As Fatima, open People. | Riverside people are not listed. Greenfield’s Class 8 B students are. |
| I3 | As Leela, open the exam board. | The science paper scheduled for 1 June 2027 is there. Riverside’s Motion papers are not. |

## Settings

| Id | Steps | Expected |
| --- | --- | --- |
| T1 | As Fatima, look for viva, practicals, and the parent portal. | They are off. Those links are not in the teacher or student menus. |
| T2 | As Rohan, confirm the parent portal is on. As Neelam, open Results. | Published marks for Aarav are listed. The answer key is not. |

## Before calling a run passed

- `npm test` is green.
- S1, S2, P1, P8, P9, P11, E1, E4, E6, E9, and I1 have been run on this build.
- Any person created for the run has been deleted, or the database has been reset.
- Failures are written with the account, the case id, and the text on the screen. Screenshots are kept for a failed paper step or a failed People action.
