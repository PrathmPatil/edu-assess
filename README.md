# Pariksha

Syllabus to a published result, inside one school workspace.

A teacher drafts a paper from the school’s question bank. The draft is checked for marks, options, and an answer key. An examination controller approves it, which freezes the question versions, then opens it for the class. Students sit it on a server-side clock. Written answers can receive a suggestion; a person confirms the official mark before results are published.

This slice is the examination path for many schools on one platform. It is not a full school ERP.

## What you can do

- **Superadmin** creates a school, then activates, suspends, or archives it. The platform list shows counts, not student scripts or answer keys. Platform activity includes every school’s API calls and failed sign-ins for unknown emails. Passwords are not written to the log.
- **School admin** adds the academic year, classes, subjects, teachers, students, parents, and invigilators. A student is added under People with a class and a roll number, one at a time or from the Excel sample (Name, Email, Password, Class, Roll number). That class is who receives a paper when it opens. A pasted syllabus becomes chapters. Programming stores one practice paper, the same ten beginner programs, for Class 9 A and Class 10 A. A teacher can also save several programs on New question. A generated Programming Language draft includes the practice program for a ticked chapter and every program saved for that chapter. It does not add objective questions. Sample programs are Python and stay on the answer key; the server does not run them. Settings turn viva, practicals, and the parent portal on or off, and set how long answer text is kept. Activity lists each API status with the browser, system, device, and address captured at sign-in.
- **Teacher** keeps a question bank, adds one question or several, and can edit a bank question or remove one that is not already on a paper. Editing the bank leaves a paper’s existing copy as it is. The teacher generates a draft, edits or replaces questions on that draft, and submits it for approval. For Programming Language, New question saves multiple programs, each with a function name, sample cases, and a sample answer. The examination controller is notified. Class projects hold a file folder and a chat with the class. The marking queue shows suggestions separately from the official mark. With viva or practicals on, the same teacher schedules an oral and a lab task.
- **Examination controller** returns, approves, schedules, opens, closes, or cancels a paper, and publishes results from Marking after choosing one class and one subject, only when every submitted script in those closed papers has a confirmed mark. Each student row opens that script. Approving tells the teacher. Scheduling or opening tells the teacher and the students in that class. Publishing writes a notification: students and linked parents see only their own marks, and the teacher and school office are pointed at the class sheet. The same page downloads a class marksheet, a CSV register, and printable result cards, and can send the result again. Email uses Brevo’s free plan when `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` are set. Without them, the messages stay in Notifications and the email is held. Opening a paper sets sitting access: copy and paste, camera, microphone, a note when someone leaves the tab, and whole-screen share. Screen share pauses the paper if the student leaves the tab, and the live exam shows a preview of every student who is writing. When the camera is required, the student checks it before the clock starts. During the exam the preview is hidden and the school records the video; a required microphone is included in that recording. A microphone on its own is checked and not stored. The invigilator can watch a saved recording from the sitting desk. After publish, the class sheet is a table of marks.
- **Invigilator** sees who has started, who has submitted, and the sitting checks (tab leaves, blocked copy or paste, camera on or off). The desk does not include the paper or the answer key.
- **Student** starts an exam, and answers save on the server. A scheduled or open sitting appears in Notifications, and only for students enrolled in that class. Projects opens the class folder, a file such as `hello.py`, and the chat beside it. Before the clock starts, the student sees the examiner's sitting checks and allows the camera or microphone when those are required. A required camera records during the exam with the preview hidden. Programming Language opens as a coding test: question list, sample cases, hidden cases, and Previous, Save, Run, and Submit. Python and JavaScript run in the browser. TypeScript, Java, C, C++, C#, Go, PHP, Ruby, Kotlin, Swift, and Rust are saved for the teacher. The server does not execute student code. After submit, the script stays locked and cannot be reopened. Official results appear only after publish. An objective question shows its answer key on that result. Other answer keys appear only if the school allows them. Viva answers survive leaving the page. Practicals accept assignments and `print`, then compare the output.
- **Parent** sees published marks for a linked child, without the answer key.

A suggestion is never the official mark. Objective items that match the answer key can be confirmed automatically because the comparison is exact. Written suggestions record the model name (`pariksha-rubric-1`, or the model in `AI_MODEL` when `AI_API_KEY` and `AI_BASE_URL` are set).

## Not in this release

Billing, Hindi paper generation, emailed account invitations, and a general-purpose code runner. Result email is separate: it uses Brevo’s free plan when that key is set. An admin sets a password and shares it directly. Practical programs are limited to names, arithmetic, and `print` so student code never runs as a process on the server. Support auditors still need a school-scoped grant.

## Run it

You need Node 22 and PostgreSQL 16. Create a database and a role that can use it, then:

```bash
cp .env.example .env
npm install
npm run db:reset
npm run dev
```

`db:reset` recreates the schema and loads two schools, Riverside and Greenfield. The app listens on [http://127.0.0.1:43123](http://127.0.0.1:43123).

For a new environment, apply the SQL in `prisma/migrations` with `npm run db:migrate`, then `npm run db:seed`. Take a PostgreSQL dump before a release (`pg_dump`) and rehearse a restore. Answer text older than the school’s retention window is cleared on the next request; official marks stay.

Set `SEED_PASSWORD` in `.env` before `npm run db:seed`. Every seeded account uses that password. It is not written into the sign-in page. `DEMO_ACCOUNTS=true` lists the pilot emails; leave it unset or `false` to hide that list.

| Person | Email | Role |
| --- | --- | --- |
| Isha Varghese | isha.varghese@pariksha.test | Superadmin |
| Rohan Deshpande | rohan.deshpande@pariksha.test | School admin, Riverside |
| Kavita Menon | kavita.menon@pariksha.test | Examination controller, Riverside |
| Meera Iyer | meera.iyer@pariksha.test | Teacher, Riverside |
| Aarav Shah | aarav.shah@pariksha.test | Student, Riverside |
| Neelam Shah | neelam.shah@pariksha.test | Parent of Aarav, Riverside |
| Sana Qureshi | sana.qureshi@pariksha.test | Invigilator, Riverside |
| Fatima Rahman | fatima.rahman@pariksha.test | School admin, Greenfield |
| Leela Thomas | leela.thomas@pariksha.test | Examination controller, Greenfield |
| Joseph Mathew | joseph.mathew@pariksha.test | Teacher, Greenfield |
| Diya Nair | diya.nair@pariksha.test | Student, Greenfield, Class 8 B |
| Arjun Menon | arjun.menon@pariksha.test | Student, Greenfield, Class 8 B |
| Meher Khan | meher.khan@pariksha.test | Student, Greenfield, Class 8 B |
| Kabir Das | kabir.das@pariksha.test | Student, Greenfield, Class 8 B |

Riverside has viva and practicals on, a parent portal, a live Motion unit test, a Motion checkpoint waiting for one written mark, a Polynomials paper in review, and a Programming Language draft for Class 9 A and Class 10 A. Greenfield has an examination controller, four students in Class 8 B, a science question bank, a science practice paper approved and scheduled for 1 June 2027, and the same two programming drafts. Viva, practicals, and the parent portal are off there. The two schools cannot see each other’s papers.

## Documents

- [Business document](docs/business.md) — who the school is, how a paper and a person move, and what this release does not do.
- [Testing document](docs/testing.md) — how to run the suite, which accounts to use, and the manual checks.

## Tests

```bash
npm test
```

Tests use the `pariksha_test` database from `vitest.config.ts`, not the database in `.env`. They cover paper validation, mark caps, and a cross-school exam that must stay invisible. The manual checks are in the testing document.

## How a paper moves

The teacher generates a draft, then submits it for approval. A student cannot see a draft or a paper still in review, including from a direct address. The examination controller approves it, which freezes the question versions, and then opens it now or on a schedule. Opening creates an attempt for each student currently in the class. Each of those steps writes a notification for the people it concerns: the controller when a paper is waiting, the teacher when it is approved or returned, and the teacher plus that class when it is scheduled, opened, closed, or published. Notifications is in every workspace. A person only sees their own.

Closing a live exam submits anyone still writing and grades the scripts. Publishing is allowed only when the exam is closed, nobody is still writing, and no submitted script is left as a suggestion. Cancelling is only possible before the exam is live.

Times in the product are shown in Asia/Kolkata.
# pariksha
