# Pariksha business document

Pariksha is the examination workspace for a school. A teacher prepares a paper, an examination controller releases it to one class, students sit it, and a person confirms the marks before results go out. The same workspace holds the people, the class list, and the notices for that paper.

It is for many schools on one platform. One school never sees another school’s people, papers, or results. It is not a full school ERP: there is no billing, no emailed invitation, and no Hindi paper generation in this release.

Times shown in the product are in Asia/Kolkata.

## Who it is for

| Person | What they are responsible for |
| --- | --- |
| Platform superadmin | Opens a school, then activates, suspends, or archives it. Sees counts, not student scripts or answer keys. |
| School admin | Sets up the year, classes, subjects, and people. Turns viva, practicals, and the parent portal on or off. |
| Principal and academic coordinator | See the school’s setup, people, and exams. They do not add, change, or remove people. |
| Teacher | Keeps the question bank, drafts a paper, and confirms written marks. |
| Examination controller | Approves a paper, then schedules or opens it for the class. Closes it, and publishes results when every submitted script has a confirmed mark. |
| Invigilator | Watches who has started and who has submitted. Does not see the paper or the answer key. |
| Student | Sits a paper only after it is scheduled or opened for their class. |
| Parent | Sees published marks for one linked child, without the answer key. The parent portal can be turned off. |

## The promise to a school

A class receives a paper only when the controller opens or schedules it. A draft, or a paper still waiting for approval, is not shown to students, including if someone has the address.

The class is decided when the student is added. A school admin adds the student under People, into one class, with a roll number, or uploads many students from the Excel sample. Opening a paper creates a sitting for every student in that class at that moment.

A suggestion is never the official mark. Objective answers that match the key can be confirmed automatically. Written answers can receive a suggestion, and a person confirms the mark before results are published.

## How a paper moves

1. The teacher generates a draft from the school’s question bank and checks marks, options, and the answer key.
2. The teacher submits it. The examination controller is notified.
3. The controller approves it. The question versions freeze. The teacher is notified. The controller can also send it back to the teacher.
4. The controller opens it now, or sets a date and time, and chooses the sitting checks: copy and paste, camera, microphone, a tab note, and whole-screen share. The teacher and the students in that class are notified. If the open time is still in the future, students see it as not yet open. Whole-screen share pauses the paper when the student leaves the tab, and the controller watches every live preview on that exam.
5. Students sign in and sit the paper. Answers save on the server. The clock is on the server. After they submit, the paper cannot be opened again. A released result is the only later view, and an objective paper includes the answer key.
6. The controller closes the paper. Anyone still writing is submitted.
7. On Marking, the controller filters one class and one subject, then publishes every closed paper in that pair. A paper stays closed while a submitted script still has an unconfirmed suggestion. Each row opens that student’s script. Publishing writes a notification. Students and linked parents see only their own marks. The teacher and the school office are pointed at the class sheet. Lists of papers, people, activity, and the question bank are tables with search, filters, and ten rows per page.
8. The controller can open the whole class sheet, download a marksheet, a CSV register, or result cards, and send the result again. Email uses Brevo’s free plan when that key is set. Students see official results. The answer key appears only if the school has allowed it. A parent sees the marks, not the key.

Cancelling is only possible before the paper is live. A live paper is closed, not cancelled.

Each of those steps writes a notice only for the people it concerns. A person sees only their own notices.

## How people are handled

Only a school admin can add, update, activate, deactivate, or delete a person.

- **Add.** Name, email, and a password the admin shares directly. A student also needs a class and a roll number. That creates the sign-in and the place in the class together. Add students in Excel uses the same fields for many students at once. A parent is linked to one student.
- **Update.** Name, email, and an optional new password. For a student, also the class and roll number. One class per student in a year. A roll number cannot be reused in the same class.
- **Status.** One switch on the People table. On means the person can sign in. Off means they cannot. Exam records stay. The signed-in admin cannot turn off their own account, and a school must keep at least one active school admin.
- **Delete.** The last column removes the person from the school. This cannot be undone. Papers they created stay and are kept under the admin who deleted them. That person’s own sittings are removed with them. The signed-in admin cannot delete their own account.

The People list can be searched and filtered by role and by Active or Deactivated. The filtered rows are a table.

## What a school can rely on

- Two schools cannot open each other’s papers, people, or notices.
- Passwords are not emailed and are not written into the activity log. The admin sets a password of at least 8 characters, with a letter and a number, and shares it.
- Activity records each sign-in and API call with the browser, system, device, and address captured at sign-in. The list does not show HTTP status codes.
- The school chooses how long answer text is kept. After that window, the answer text is cleared. Official marks stay.
- Viva and practicals are optional and are off until the school turns them on.
- Programming practice is a coding paper: the student sees the title first, then the question. Python and JavaScript run in the browser. Other languages are saved for the teacher. The server does not run student code.
- Sitting checks (copy and paste, camera, microphone, leaving the tab) are set when the paper is opened. The invigilator sees those checks, not the paper.

## What this release does not do

Billing, Hindi paper generation, emailed invitations, and a general-purpose code runner. An auditor who is not a member of the school still needs a school-scoped grant. Practical programs are limited to names, arithmetic, and `print`.

## A school is ready when

- The year, at least one class, and the subjects exist.
- Students are in the class that should receive the paper, and each can sign in.
- A teacher can draft a paper and an examination controller can approve and open it.
- A student in that class can see the paper only after it is scheduled or opened, and a student in another class cannot.
- Results are published only after marks are confirmed, and the parent, if the portal is on, sees marks without the key.
