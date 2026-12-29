import dotenv from "dotenv";
import pool from "../db/pool.js";
import { getDefaultCourseThumbnailUrl } from "../utils/fileUrl.js";
import * as coursesQueries from "../modules/courses/courses.queries.js";
import * as quizzesQueries from "../modules/quizzes/quizzes.queries.js";
import * as practiceQuizzesQueries from "../modules/practiceQuizzes/practiceQuizzes.queries.js";
import * as enrollmentsQueries from "../modules/enrollments/enrollments.queries.js";
import * as resourcesQueries from "../modules/resources/resources.queries.js";
import * as announcementsQueries from "../modules/announcements/announcements.queries.js";
import * as lessonNotesQueries from "../modules/lessonNotes/lessonNotes.queries.js";
import * as videoBookmarksQueries from "../modules/videoBookmarks/videoBookmarks.queries.js";
import * as portfolioQueries from "../modules/portfolio/portfolio.queries.js";
import * as tasksQueries from "../modules/tasks/tasks.queries.js";
import * as discussionsQueries from "../modules/discussions/discussions.queries.js";
import * as messagingQueries from "../modules/messaging/messaging.queries.js";
import * as reviewsQueries from "../modules/reviews/reviews.queries.js";
import * as refundsQueries from "../modules/refunds/refunds.queries.js";
import { recordActivity } from "../modules/gamification/gamification.controller.js";
import { issueCertificateForStudent } from "../modules/certificates/certificates.controller.js";
import * as learningPathsQueries from "../modules/learningPaths/learningPaths.queries.js";
import { checkAndMaybeIssueCertificate } from "../modules/enrollments/enrollments.controller.js";

dotenv.config();

/**
 * One-time, explicitly-run seed of realistic, interconnected demo data across
 * every feature/table this project has, so the three main demo accounts
 * (student@gmail.com, instructor@gmail.com, admin@gmail.com - see seed.js)
 * have something real to look at in every portal instead of empty states.
 * Run with: npm run seed:demo (after `npm run seed`, which creates the
 * accounts this script enrolls/assigns work to).
 *
 * Idempotent at the course level (checked by slug) - rerunning skips courses
 * that already exist rather than duplicating them.
 */

// Resolved at runtime (see resolveDemoIds) instead of hardcoded - these ids
// change every time the database is reseeded from scratch, so hardcoding
// them silently corrupts/crashes the seed the moment the DB is reset.
let STUDENT_ID; // student@gmail.com
let STUDENT2_ID; // student@mentorsacademia.local - a second student, used for the waitlist demo
let INSTRUCTOR_ID; // instructor@gmail.com
let ADMIN_ID; // admin@mentorsacademia.local (reviewed_by needs a real admin id)
let CATEGORY = {};

const THUMBNAIL = getDefaultCourseThumbnailUrl();
const SAMPLE_IMAGE = "/sample-certificate.png"; // placeholder asset already referenced elsewhere in this project for demo file URLs

/**
 * Looks up the demo accounts/categories `npm run seed` creates, by email/name
 * rather than assuming fixed ids - safe to run against a freshly reseeded,
 * previously-wiped database.
 */
async function resolveDemoIds() {
    const emails = {
        STUDENT_ID: "student@gmail.com",
        STUDENT2_ID: "student@mentorsacademia.local",
        INSTRUCTOR_ID: "instructor@gmail.com",
        ADMIN_ID: "admin@mentorsacademia.local"
    };
    const resolved = {};
    for (const [key, email] of Object.entries(emails)) {
        const [rows] = await pool.execute("SELECT id FROM users WHERE email = ? LIMIT 1", [email]);
        if (!rows[0]) throw new Error(`Demo account "${email}" not found - run \`npm run seed\` first.`);
        resolved[key] = rows[0].id;
    }
    STUDENT_ID = resolved.STUDENT_ID;
    STUDENT2_ID = resolved.STUDENT2_ID;
    INSTRUCTOR_ID = resolved.INSTRUCTOR_ID;
    ADMIN_ID = resolved.ADMIN_ID;

    const categoryNames = {
        webDev: "Web Development",
        dataScience: "Data Science",
        design: "Design",
        personalDev: "Personal Development",
        business: "Business"
    };
    for (const [key, name] of Object.entries(categoryNames)) {
        const [rows] = await pool.execute("SELECT id FROM categories WHERE name = ? LIMIT 1", [name]);
        if (!rows[0]) throw new Error(`Category "${name}" not found - run \`npm run seed\` first.`);
        CATEGORY[key] = rows[0].id;
    }
}

function daysFromNow(days) {
    return new Date(Date.now() + days * 86400000);
}

async function findCourseBySlug(slug) {
    const [rows] = await pool.execute("SELECT * FROM courses WHERE slug = ? LIMIT 1", [slug]);
    return rows[0] || null;
}

async function markLessonPublished(lessonId) {
    await pool.execute("UPDATE lessons SET status = 'published' WHERE id = ?", [lessonId]);
}

async function seedJavaScriptBootcamp() {
    const slug = "complete-javascript-bootcamp-demo";
    const existing = await findCourseBySlug(slug);
    if (existing) {
        console.log(`Course already seeded: ${slug}, skipping.`);
        return existing;
    }

    const course = await coursesQueries.createCourse({
        title: "Complete JavaScript Bootcamp",
        slug,
        instructorId: INSTRUCTOR_ID,
        categoryId: CATEGORY.webDev,
        level: "intermediate",
        durationText: "6 weeks",
        durationHours: 40,
        description:
            "A hands-on bootcamp covering modern JavaScript from variables and functions through DOM manipulation and real event-driven UI building.",
        outcomes: ["Write modern, idiomatic JavaScript", "Manipulate the DOM confidently", "Debug real-world event-driven bugs"],
        prerequisites: ["Basic HTML/CSS"],
        targetAudience: ["Beginner to intermediate web developers"],
        thumbnailUrl: THUMBNAIL,
        requiresEnrollmentApproval: false,
        capacity: null,
        price: null
    });
    await coursesQueries.updateCourse(course.id, { status: "published" });

    const m1 = await coursesQueries.createModule({ courseId: course.id, title: "JavaScript Fundamentals", position: 0 });
    const l1 = await coursesQueries.createLesson({
        moduleId: m1.id,
        courseId: course.id,
        title: "Variables and Data Types",
        description: "let, const, var, and JavaScript's primitive data types.",
        contentType: "video",
        videoUrl: "https://www.youtube.com/watch?v=W6NZfCO5SIk",
        durationSeconds: 900,
        position: 0,
        isPreview: true
    });
    await markLessonPublished(l1.id);

    const l2 = await coursesQueries.createLesson({
        moduleId: m1.id,
        courseId: course.id,
        title: "Functions and Scope",
        description: "Function declarations, closures, and lexical scope.",
        contentType: "video",
        videoUrl: "https://www.youtube.com/watch?v=xUI5Tsl2JpY",
        durationSeconds: 1100,
        position: 1,
        releaseAt: daysFromNow(5) // drip content demo - still locked
    });
    await markLessonPublished(l2.id);

    const m2 = await coursesQueries.createModule({ courseId: course.id, title: "DOM Manipulation", position: 1 });
    const l3 = await coursesQueries.createLesson({
        moduleId: m2.id,
        courseId: course.id,
        title: "Selecting Elements",
        description: "querySelector, querySelectorAll, and traversing the DOM.",
        contentType: "video",
        videoUrl: "https://www.youtube.com/watch?v=y17RuWkWdn8",
        durationSeconds: 800,
        position: 0
    });
    await markLessonPublished(l3.id);

    const l4 = await coursesQueries.createLesson({
        moduleId: m2.id,
        courseId: course.id,
        title: "Event Handling",
        description: "addEventListener, event delegation, and the event object.",
        contentType: "video",
        videoUrl: "https://www.youtube.com/watch?v=XF1_MlZ5l6M",
        durationSeconds: 950,
        position: 1
    });
    await markLessonPublished(l4.id);

    // Lesson resources + a quiz + a discussion thread on L1
    await resourcesQueries.create({ lessonId: l1.id, title: "Lesson slides (PDF)", fileUrl: SAMPLE_IMAGE, fileSize: 184000 });
    const quizId = await quizzesQueries.upsertQuiz({
        lessonId: l1.id,
        courseId: course.id,
        title: "Variables and Data Types Quiz",
        passingScore: 70,
        questions: [
            {
                text: "Which keyword declares a block-scoped, reassignable variable?",
                options: [
                    { text: "let", isCorrect: true, explanation: "let is block-scoped and reassignable; const is block-scoped but not reassignable." },
                    { text: "var", isCorrect: false, explanation: "var is function-scoped, not block-scoped." }
                ]
            },
            {
                text: "What does typeof null return?",
                options: [
                    { text: "\"object\"", isCorrect: true, explanation: "This is a long-standing JavaScript quirk." },
                    { text: "\"null\"", isCorrect: false, explanation: "There is no \"null\" typeof result." }
                ]
            },
            {
                text: "Which of these is a primitive type?",
                options: [
                    { text: "string", isCorrect: true, explanation: "Strings, numbers, booleans, null, undefined, and symbols are primitives." },
                    { text: "Array", isCorrect: false, explanation: "Arrays are objects, not primitives." }
                ]
            }
        ]
    });
    const question = await discussionsQueries.createQuestion({
        lessonId: l1.id,
        courseId: course.id,
        authorId: STUDENT_ID,
        body: "Why would I use const over let if they're both block-scoped?"
    });
    await discussionsQueries.createAnswer({
        questionId: question.id,
        authorId: INSTRUCTOR_ID,
        body: "const signals intent - it documents that the binding itself never gets reassigned, which makes the code easier to reason about. The value can still be mutated if it's an object/array."
    });

    // Announcements
    await announcementsQueries.create({
        courseId: course.id,
        instructorId: INSTRUCTOR_ID,
        title: "Welcome to the bootcamp!",
        message: "Glad to have you here. Start with Module 1 and don't hesitate to ask questions on any lesson."
    });
    await announcementsQueries.create({
        courseId: course.id,
        instructorId: INSTRUCTOR_ID,
        title: "New lesson added: Event Handling",
        message: "I've just published the Event Handling lesson under DOM Manipulation - check it out."
    });

    // Tasks: one upcoming (with a rubric, graded), one overdue (not submitted) - for Calendar & Deadlines
    const task1 = await tasksQueries.createTask({
        courseId: course.id,
        instructorId: INSTRUCTOR_ID,
        title: "Build a To-Do List App",
        description: "Build a small to-do list app using only vanilla JavaScript DOM APIs - no frameworks.",
        dueDate: daysFromNow(3),
        totalMarks: 100
    });
    await pool.execute("UPDATE tasks SET status = 'published' WHERE id = ?", [task1.id]);
    await tasksQueries.replaceRubricCriteria(task1.id, [
        { label: "Functionality", maxMarks: 50 },
        { label: "Code Quality", maxMarks: 30 },
        { label: "UI/UX", maxMarks: 20 }
    ]);
    const submission1 = await tasksQueries.createSubmission({
        taskId: task1.id,
        studentId: STUDENT_ID,
        description: "Here's my to-do list app - supports add, complete, and delete with localStorage persistence."
    });
    await tasksQueries.upsertResult({ taskId: task1.id, studentId: STUDENT_ID, submissionId: submission1.id, obtainedMarks: 88, gradedBy: INSTRUCTOR_ID });
    const criteria = await tasksQueries.listRubricCriteria(task1.id);
    await tasksQueries.setCriterionScores(
        task1.id,
        STUDENT_ID,
        criteria.map((c) => ({
            criterionId: c.id,
            score: c.label === "Functionality" ? 45 : c.label === "Code Quality" ? 25 : 18,
            feedback: c.label === "UI/UX" ? "Clean, could use a bit more spacing." : null
        }))
    );

    const task2 = await tasksQueries.createTask({
        courseId: course.id,
        instructorId: INSTRUCTOR_ID,
        title: "JS Quiz Prep Worksheet",
        description: "Complete the worksheet covering this module's quiz topics before the next lesson.",
        dueDate: daysFromNow(-2),
        totalMarks: 50
    });
    await pool.execute("UPDATE tasks SET status = 'published' WHERE id = ?", [task2.id]);

    // Enrollment + progress
    const enrollment = await enrollmentsQueries.createEnrollment({ studentId: STUDENT_ID, courseId: course.id, status: "approved" });
    await pool.execute("UPDATE enrollments SET time_spent_minutes = 145, last_tracked_at = NOW() WHERE id = ?", [enrollment.id]);
    await enrollmentsQueries.upsertLessonProgress({ enrollmentId: enrollment.id, lessonId: l1.id, status: "completed" });
    await enrollmentsQueries.upsertLessonProgress({ enrollmentId: enrollment.id, lessonId: l3.id, status: "completed" });

    // Quiz attempt (passed, 100%) - today, feeds the weekly-quiz mission + perfect-score badge
    await quizzesQueries.recordAttempt({ quizId, studentId: STUDENT_ID, score: 100, passed: true });

    // Lesson notes + video bookmark on L1
    await lessonNotesQueries.create({
        studentId: STUDENT_ID,
        lessonId: l1.id,
        body: "Remember: let/const are block-scoped, var is function-scoped. typeof null === 'object' is a historical quirk, not a bug."
    });
    await videoBookmarksQueries.create({ studentId: STUDENT_ID, lessonId: l1.id, timestampSeconds: 125, title: "Primitive types recap" });

    // Portfolio - share the graded to-do app submission publicly
    await portfolioQueries.create({ studentId: STUDENT_ID, submissionId: submission1.id, note: "My first vanilla-JS project - a to-do list app with localStorage.", isPublic: true });

    // Review - pre-approved so it shows on the public course page immediately,
    // the way a real review looks once an admin has already moderated it.
    const review = await reviewsQueries.createReview({ courseId: course.id, studentId: STUDENT_ID, rating: 5, comment: "Great course, really clear explanations and the DOM module especially clicked for me." });
    await pool.execute("UPDATE reviews SET status = 'approved', reviewed_by = ?, reviewed_at = NOW() WHERE id = ?", [ADMIN_ID, review.id]);

    // Messaging
    const conversation = await messagingQueries.getOrCreateConversation({ instructorId: INSTRUCTOR_ID, studentId: STUDENT_ID, courseId: course.id });
    const m1msg = await messagingQueries.createMessage({ conversationId: conversation.id, senderId: INSTRUCTOR_ID, body: "Welcome to the course! Let me know if you have any questions as you go." });
    await pool.execute("UPDATE messages SET read_at = ? WHERE id = ?", [daysFromNow(-1), m1msg.id]);
    const m2msg = await messagingQueries.createMessage({ conversationId: conversation.id, senderId: STUDENT_ID, body: "Thanks! Quick question about the quiz on Variables and Data Types - is typeof null really meant to return \"object\"?" });
    await pool.execute("UPDATE messages SET read_at = NOW() WHERE id = ?", [m2msg.id]);
    await messagingQueries.createMessage({ conversationId: conversation.id, senderId: INSTRUCTOR_ID, body: "Yes, that's a 25-year-old JavaScript quirk everyone runs into eventually - it's in the quiz on purpose!" });
    // last message deliberately left unread by the student

    console.log(`Seeded course: ${course.title} (id ${course.id})`);
    return course;
}

async function seedDataSciencePaidCourse() {
    const slug = "data-science-with-python-demo";
    const existing = await findCourseBySlug(slug);
    if (existing) {
        console.log(`Course already seeded: ${slug}, skipping.`);
        return existing;
    }

    const course = await coursesQueries.createCourse({
        title: "Data Science with Python",
        slug,
        instructorId: INSTRUCTOR_ID,
        categoryId: CATEGORY.dataScience,
        level: "beginner",
        durationText: "8 weeks",
        durationHours: 50,
        description: "An introduction to data analysis with Python - pandas, NumPy, and your first real datasets.",
        outcomes: ["Load and clean real datasets with pandas", "Perform exploratory data analysis"],
        prerequisites: ["Basic Python syntax"],
        targetAudience: ["Aspiring data analysts"],
        thumbnailUrl: THUMBNAIL,
        requiresEnrollmentApproval: false,
        capacity: null,
        price: 4999
    });
    await coursesQueries.updateCourse(course.id, { status: "published" });

    const m1 = await coursesQueries.createModule({ courseId: course.id, title: "Python Basics", position: 0 });
    const l1 = await coursesQueries.createLesson({
        moduleId: m1.id,
        courseId: course.id,
        title: "Intro to Python",
        description: "Python syntax, variables, and your development environment.",
        contentType: "video",
        videoUrl: "https://www.youtube.com/watch?v=kqtD5dpn9C8",
        durationSeconds: 1200,
        position: 0,
        isPreview: true
    });
    await markLessonPublished(l1.id);

    // Approved, paid enrollment - with a pending refund request for the admin to act on live.
    const enrollment = await enrollmentsQueries.createEnrollment({ studentId: STUDENT_ID, courseId: course.id, status: "approved" });
    await enrollmentsQueries.setPaymentProof(enrollment.id, { paymentStatus: "pending", paymentProofUrl: SAMPLE_IMAGE });
    await pool.execute(
        "UPDATE enrollments SET payment_status = 'approved', payment_reviewed_by = ?, payment_reviewed_at = ? WHERE id = ?",
        [ADMIN_ID, daysFromNow(-3), enrollment.id]
    );
    await refundsQueries.createRefundRequest({
        enrollmentId: enrollment.id,
        studentId: STUDENT_ID,
        courseId: course.id,
        reason: "The course content doesn't match what was advertised in the description - I was expecting more hands-on projects."
    });

    console.log(`Seeded course: ${course.title} (id ${course.id})`);
    return course;
}

async function seedWaitlistDemoCourse() {
    const slug = "ui-ux-design-fundamentals-demo";
    const existing = await findCourseBySlug(slug);
    if (existing) {
        console.log(`Course already seeded: ${slug}, skipping.`);
        return existing;
    }

    const course = await coursesQueries.createCourse({
        title: "UI/UX Design Fundamentals",
        slug,
        instructorId: INSTRUCTOR_ID,
        categoryId: CATEGORY.design,
        level: "beginner",
        durationText: "4 weeks",
        durationHours: 20,
        description: "The core principles of user interface and user experience design, with practical critique exercises.",
        outcomes: ["Apply core UI/UX heuristics to a real interface"],
        prerequisites: [],
        targetAudience: ["Designers and developers new to UX"],
        thumbnailUrl: THUMBNAIL,
        requiresEnrollmentApproval: false,
        capacity: 1,
        price: null
    });
    await coursesQueries.updateCourse(course.id, { status: "published" });

    const m1 = await coursesQueries.createModule({ courseId: course.id, title: "Design Thinking", position: 0 });
    const l1 = await coursesQueries.createLesson({
        moduleId: m1.id,
        courseId: course.id,
        title: "Introduction to Design Thinking",
        description: "The five stages of design thinking and why they matter.",
        contentType: "video",
        videoUrl: "https://www.youtube.com/watch?v=_r0VX-aU_T8",
        durationSeconds: 700,
        position: 0,
        isPreview: true
    });
    await markLessonPublished(l1.id);

    // The one seat is taken by student2, so student (the main demo account) is waitlisted.
    await enrollmentsQueries.createEnrollment({ studentId: STUDENT2_ID, courseId: course.id, status: "approved" });
    const waitlisted = await enrollmentsQueries.createEnrollment({ studentId: STUDENT_ID, courseId: course.id, status: "pending" });
    await enrollmentsQueries.setEnrollmentStatus(waitlisted.id, { status: "waitlisted" });

    console.log(`Seeded course: ${course.title} (id ${course.id})`);
    return course;
}

async function seedCompletedCourseWithCertificate() {
    const slug = "html-css-crash-course-demo";
    const existing = await findCourseBySlug(slug);
    if (existing) {
        console.log(`Course already seeded: ${slug}, skipping.`);
        return existing;
    }

    const course = await coursesQueries.createCourse({
        title: "HTML & CSS Crash Course",
        slug,
        instructorId: INSTRUCTOR_ID,
        categoryId: CATEGORY.webDev,
        level: "beginner",
        durationText: "1 week",
        durationHours: 4,
        description: "A fast, focused introduction to HTML structure and CSS styling - finish it in an afternoon.",
        outcomes: ["Structure a web page with semantic HTML", "Style it with CSS"],
        prerequisites: [],
        targetAudience: ["Complete beginners"],
        thumbnailUrl: THUMBNAIL,
        requiresEnrollmentApproval: false,
        capacity: null,
        price: null
    });
    await coursesQueries.updateCourse(course.id, { status: "published" });

    const m1 = await coursesQueries.createModule({ courseId: course.id, title: "Basics", position: 0 });
    const l1 = await coursesQueries.createLesson({
        moduleId: m1.id,
        courseId: course.id,
        title: "Structuring a Page with HTML",
        description: "Semantic tags, document structure, and accessibility basics.",
        contentType: "video",
        videoUrl: "https://www.youtube.com/watch?v=UB1O30fR-EE",
        durationSeconds: 600,
        position: 0,
        isPreview: true
    });
    await markLessonPublished(l1.id);

    const quizId = await quizzesQueries.upsertQuiz({
        lessonId: l1.id,
        courseId: course.id,
        title: "HTML Basics Quiz",
        passingScore: 70,
        questions: [
            {
                text: "Which tag is used for the most important heading on a page?",
                options: [
                    { text: "<h1>", isCorrect: true, explanation: "<h1> is the top-level heading." },
                    { text: "<header>", isCorrect: false, explanation: "<header> is a layout landmark, not a heading level." }
                ]
            }
        ]
    });

    const enrollment = await enrollmentsQueries.createEnrollment({ studentId: STUDENT_ID, courseId: course.id, status: "approved" });
    await pool.execute("UPDATE enrollments SET time_spent_minutes = 240, last_tracked_at = NOW() WHERE id = ?", [enrollment.id]);
    await enrollmentsQueries.upsertLessonProgress({ enrollmentId: enrollment.id, lessonId: l1.id, status: "completed" });
    await quizzesQueries.recordAttempt({ quizId, studentId: STUDENT_ID, score: 100, passed: true });
    await enrollmentsQueries.markEnrollmentCompleted(enrollment.id);

    try {
        await issueCertificateForStudent({ course, studentId: STUDENT_ID, studentName: "Demo Student" });
        console.log(`Issued a real certificate for course: ${course.title}`);
    } catch (error) {
        console.warn(`Could not issue a certificate for "${course.title}": ${error.message}`);
    }

    console.log(`Seeded course: ${course.title} (id ${course.id})`);
    return course;
}

async function seedBrowsableCatalogueCourse() {
    const slug = "digital-marketing-fundamentals-demo";
    const existing = await findCourseBySlug(slug);
    if (existing) {
        console.log(`Course already seeded: ${slug}, skipping.`);
        return existing;
    }

    const course = await coursesQueries.createCourse({
        title: "Digital Marketing Fundamentals",
        slug,
        instructorId: INSTRUCTOR_ID,
        categoryId: CATEGORY.business,
        level: "beginner",
        durationText: "3 weeks",
        durationHours: 15,
        description: "SEO, social media, and email marketing basics for a small business or personal brand.",
        outcomes: ["Plan a basic digital marketing strategy"],
        prerequisites: [],
        targetAudience: ["Small business owners, marketers starting out"],
        thumbnailUrl: THUMBNAIL,
        requiresEnrollmentApproval: false,
        capacity: null,
        price: null
    });
    await coursesQueries.updateCourse(course.id, { status: "published" });

    const m1 = await coursesQueries.createModule({ courseId: course.id, title: "Getting Started", position: 0 });
    const l1 = await coursesQueries.createLesson({
        moduleId: m1.id,
        courseId: course.id,
        title: "What is Digital Marketing?",
        description: "An overview of the channels covered in this course.",
        contentType: "video",
        videoUrl: "https://www.youtube.com/watch?v=nU-IIXBWlS4",
        durationSeconds: 500,
        position: 0,
        isPreview: true
    });
    await markLessonPublished(l1.id);

    // A review from the second student, and an unanswered question - gives the
    // admin Q&A moderation queue something still pending.
    await reviewsQueries.createReview({ courseId: course.id, studentId: STUDENT2_ID, rating: 4, comment: "Solid overview course, would like a bit more depth on paid ads." });
    await discussionsQueries.createQuestion({
        lessonId: l1.id,
        courseId: course.id,
        authorId: STUDENT2_ID,
        body: "Does this course cover paid advertising (Google/Meta ads) in later lessons, or is it organic-only?"
    });

    console.log(`Seeded course: ${course.title} (id ${course.id})`);
    return course;
}

async function seedPracticeQuizzes(jsCourse) {
    const [existing] = await pool.execute("SELECT id FROM practice_quizzes WHERE title = 'JavaScript Skills Check' LIMIT 1");
    if (existing.length > 0) {
        console.log("Practice quizzes already seeded, skipping.");
        return;
    }

    const assessmentId = await practiceQuizzesQueries.create({
        kind: "skill_assessment",
        categoryId: CATEGORY.webDev,
        courseId: null,
        title: "JavaScript Skills Check",
        description: "A quick self-check before (or after) studying JavaScript fundamentals.",
        createdBy: ADMIN_ID,
        questions: [
            {
                text: "What does === check that == does not?",
                options: [
                    { text: "Type, in addition to value", isCorrect: true, explanation: "=== is strict equality: no type coercion." },
                    { text: "Nothing, they're identical", isCorrect: false, explanation: "== coerces types before comparing." }
                ]
            },
            {
                text: "Which method adds an item to the end of an array?",
                options: [
                    { text: "push()", isCorrect: true, explanation: "push() appends to the end; unshift() prepends to the start." },
                    { text: "shift()", isCorrect: false, explanation: "shift() removes from the start." }
                ]
            },
            {
                text: "What is a closure?",
                options: [
                    { text: "A function that remembers its outer scope's variables", isCorrect: true, explanation: "Closures are how private state is simulated in JS." },
                    { text: "A way to close a database connection", isCorrect: false, explanation: "That's unrelated to the JS language feature." }
                ]
            }
        ]
    });

    const practiceTestId = await practiceQuizzesQueries.create({
        kind: "practice_test",
        categoryId: null,
        courseId: jsCourse.id,
        title: "JS Fundamentals Practice Test",
        description: "Unlimited practice attempts covering this course's fundamentals module.",
        createdBy: INSTRUCTOR_ID,
        questions: [
            {
                text: "Which keyword creates a variable that cannot be reassigned?",
                options: [
                    { text: "const", isCorrect: true, explanation: null },
                    { text: "let", isCorrect: false, explanation: "let allows reassignment." }
                ]
            },
            {
                text: "What does document.querySelector return if nothing matches?",
                options: [
                    { text: "null", isCorrect: true, explanation: null },
                    { text: "undefined", isCorrect: false, explanation: "It returns null, not undefined, when nothing matches." }
                ]
            },
            {
                text: "Which event fires when a user clicks an element?",
                options: [
                    { text: "click", isCorrect: true, explanation: null },
                    { text: "change", isCorrect: false, explanation: "change fires on form inputs when their value changes." }
                ]
            }
        ]
    });

    await practiceQuizzesQueries.recordAttempt({ quizId: assessmentId, studentId: STUDENT_ID, score: 100 });
    await practiceQuizzesQueries.recordAttempt({ quizId: practiceTestId, studentId: STUDENT_ID, score: 67 });
    await practiceQuizzesQueries.recordAttempt({ quizId: practiceTestId, studentId: STUDENT_ID, score: 100 });

    console.log("Seeded 2 practice quizzes (1 skill assessment, 1 practice test) with attempt history.");
}

async function seedGamificationAndNotifications() {
    // Pre-set a streak as if the student had been active for the last several
    // days, then let recordActivity (real business logic, not a raw insert)
    // credit today's real lesson-completion/quiz-pass/task-submission activity
    // above - this awards real badges/missions/points through the same path
    // the live app uses, not hand-faked values.
    await pool.execute(
        `INSERT INTO student_streaks (student_id, current_streak, longest_streak, last_activity_date)
         VALUES (?, 6, 9, DATE_SUB(CURDATE(), INTERVAL 1 DAY))
         ON DUPLICATE KEY UPDATE current_streak = 6, longest_streak = 9, last_activity_date = DATE_SUB(CURDATE(), INTERVAL 1 DAY)`,
        [STUDENT_ID]
    );
    await recordActivity(STUDENT_ID);
    console.log("Ran recordActivity for the demo student - real streak/badge/mission/points state.");

    const [existingNotif] = await pool.execute(
        "SELECT id FROM notifications WHERE user_id = ? AND title = 'Your submission was graded' AND type = 'grading' LIMIT 1",
        [STUDENT_ID]
    );
    if (existingNotif.length > 0) {
        console.log("Demo notifications already seeded, skipping.");
        return;
    }

    const notifications = [
        [STUDENT_ID, "grading", "Your submission was graded", "\"Build a To-Do List App\" was graded: 88/100.", 1],
        [STUDENT_ID, "discussion", "New reply to your question", "Your instructor replied to your question on \"Variables and Data Types\".", 1],
        [ADMIN_ID, "refund", "Refund requested", "A student requested a refund for \"Data Science with Python\"", 0]
    ];
    for (const [userId, type, title, message, isRead] of notifications) {
        await pool.execute(
            "INSERT INTO notifications (user_id, type, title, message, is_read, read_at) VALUES (?, ?, ?, ?, ?, ?)",
            [userId, type, title, message, isRead, isRead ? daysFromNow(-1) : null]
        );
    }
    console.log("Seeded a handful of realistic notifications.");
}

async function seedTestimonialAndWishlistAndContact(marketingCourse) {
    const [existingTestimonial] = await pool.execute("SELECT id FROM testimonials WHERE student_id = ?", [STUDENT_ID]);
    if (existingTestimonial.length === 0) {
        await pool.execute(
            `INSERT INTO testimonials (student_id, message, rating, status, reviewed_by, reviewed_at)
             VALUES (?, ?, 5, 'approved', ?, ?)`,
            [STUDENT_ID, "Mentors Academia completely changed how I learn - the structured courses and real feedback on assignments made all the difference.", ADMIN_ID, daysFromNow(-2)]
        );
        console.log("Seeded an approved testimonial.");
    }

    const [existingWishlist] = await pool.execute("SELECT id FROM wishlists WHERE student_id = ? AND course_id = ?", [STUDENT_ID, marketingCourse.id]);
    if (existingWishlist.length === 0) {
        await pool.execute("INSERT INTO wishlists (student_id, course_id) VALUES (?, ?)", [STUDENT_ID, marketingCourse.id]);
        console.log("Seeded 1 wishlist item.");
    }

    const [existingContact] = await pool.execute("SELECT id FROM contact_messages LIMIT 1");
    if (existingContact.length === 0) {
        await pool.execute(
            "INSERT INTO contact_messages (name, email, subject, message, status) VALUES (?, ?, ?, ?, 'new')",
            ["Ayesha Khan", "ayesha.khan.demo@example.com", "Question about instructor applications", "Hi, I submitted my instructor application last week and wanted to check on its status. Thanks!"]
        );
        await pool.execute(
            "INSERT INTO contact_messages (name, email, subject, message, status) VALUES (?, ?, ?, ?, 'read')",
            ["Bilal Ahmed", "bilal.ahmed.demo@example.com", "Refund policy question", "Does Mentors Academia offer refunds if I'm not satisfied with a paid course within the first week?"]
        );
        console.log("Seeded 2 contact messages.");
    }
}

/**
 * Enrolls a student in a path exactly the way the real enrollInPath
 * controller does - auto-approve every free course the path bundles, leave
 * any paid course for the student to pay for separately. Reused here (not
 * re-implemented ad hoc) so the seeded enrollments behave identically to a
 * real student clicking "Enroll" on the path page.
 */
async function enrollStudentInPath(studentId, path) {
    const existing = await learningPathsQueries.findPathEnrollment(studentId, path.id);
    if (!existing) await learningPathsQueries.createPathEnrollment(studentId, path.id);

    const courses = await learningPathsQueries.listCoursesForPath(path.id);
    for (const course of courses) {
        if (Number(course.price) > 0) continue; // left for the student to pay for, same as the real flow
        const existingEnrollment = await enrollmentsQueries.findEnrollment(studentId, course.id);
        if (!existingEnrollment) {
            await enrollmentsQueries.createEnrollment({ studentId, courseId: course.id, status: "approved" });
        } else if (["cancelled", "rejected"].includes(existingEnrollment.status)) {
            await enrollmentsQueries.reactivateEnrollment(existingEnrollment.id, "approved");
        }
    }
}

async function seedLearningPaths({ jsCourse, dataScienceCourse, htmlCssCourse, marketingCourse }) {
    const existing = await learningPathsQueries.findPathBySlug("web-development-specialization-demo");
    if (existing) {
        console.log("Learning paths already seeded, skipping.");
        return;
    }

    // A small, free, single-lesson course built specifically to pair with the
    // already-completed "HTML & CSS Crash Course" - finishing its one
    // lesson is enough to complete the whole path for real, through the same
    // checkAndMaybeIssueCertificate -> checkAndMaybeIssueSpecializationCertificates
    // path a real student's last lesson completion goes through.
    const jsBasics = await coursesQueries.createCourse({
        title: "JavaScript Basics for Beginners",
        slug: "javascript-basics-for-beginners-demo",
        instructorId: INSTRUCTOR_ID,
        categoryId: CATEGORY.webDev,
        level: "beginner",
        durationText: "3 days",
        description: "The absolute fundamentals of JavaScript - variables, values, and your first script.",
        outcomes: ["Write and run a first JavaScript script"],
        prerequisites: [],
        targetAudience: ["Complete beginners"],
        thumbnailUrl: THUMBNAIL,
        requiresEnrollmentApproval: false,
        capacity: null,
        price: null
    });
    await coursesQueries.updateCourse(jsBasics.id, { status: "published" });
    const jsBasicsModule = await coursesQueries.createModule({ courseId: jsBasics.id, title: "Getting Started", position: 0 });
    const jsBasicsLesson = await coursesQueries.createLesson({
        moduleId: jsBasicsModule.id,
        courseId: jsBasics.id,
        title: "Your First Script",
        description: "Writing and running a one-line JavaScript script in the browser console.",
        contentType: "video",
        videoUrl: "https://www.youtube.com/watch?v=W6NZfCO5SIk",
        durationSeconds: 400,
        position: 0,
        isPreview: true
    });
    await markLessonPublished(jsBasicsLesson.id);

    // Path A - bundles the already-completed HTML & CSS Crash Course with the
    // new one above, enrolls the demo student, and completes that one
    // remaining lesson for real - this should auto-issue a real
    // specialization certificate the same way a real student finishing a
    // path does.
    const pathA = await learningPathsQueries.createPath({
        title: "Web Development Specialization",
        slug: "web-development-specialization-demo",
        description: "Two short, focused courses that take you from zero to your first working web page and script.",
        thumbnailUrl: THUMBNAIL
    });
    await learningPathsQueries.updatePath(pathA.id, { status: "published" });
    await learningPathsQueries.setPathCourses(pathA.id, [htmlCssCourse.id, jsBasics.id]);
    await enrollStudentInPath(STUDENT_ID, pathA);

    const jsBasicsEnrollment = await enrollmentsQueries.findEnrollment(STUDENT_ID, jsBasics.id);
    await enrollmentsQueries.upsertLessonProgress({ enrollmentId: jsBasicsEnrollment.id, lessonId: jsBasicsLesson.id, status: "completed" });
    await checkAndMaybeIssueCertificate({ enrollment: jsBasicsEnrollment, course: jsBasics, studentId: STUDENT_ID });

    // Path B - two already-published demo courses bundled into a track, left
    // in-progress (enrolled, nothing extra completed) - the "still working
    // on it" state. Enrolls both demo students.
    const pathB = await learningPathsQueries.createPath({
        title: "Frontend Engineering Track",
        slug: "frontend-engineering-track-demo",
        description: "Go from JavaScript fundamentals to building real UI with a strong marketing/communication foundation.",
        thumbnailUrl: THUMBNAIL
    });
    await learningPathsQueries.updatePath(pathB.id, { status: "published" });
    await learningPathsQueries.setPathCourses(pathB.id, [jsCourse.id, marketingCourse.id]);
    await enrollStudentInPath(STUDENT_ID, pathB);
    await enrollStudentInPath(STUDENT2_ID, pathB);

    // Path C - mixes one already-paid, already-enrolled course with a free
    // one - demonstrates a path whose bundle includes a paid course the
    // student separately paid for on its own.
    const pathC = await learningPathsQueries.createPath({
        title: "Data Science Specialization",
        slug: "data-science-specialization-demo",
        description: "Python fundamentals and data analysis, paired with a marketing elective.",
        thumbnailUrl: THUMBNAIL
    });
    await learningPathsQueries.updatePath(pathC.id, { status: "published" });
    await learningPathsQueries.setPathCourses(pathC.id, [dataScienceCourse.id, marketingCourse.id]);
    await enrollStudentInPath(STUDENT_ID, pathC);

    console.log("Seeded 3 learning paths (1 completed with a real specialization certificate, 1 in-progress, 1 mixed free/paid).");
}

async function run() {
    await resolveDemoIds();
    const jsCourse = await seedJavaScriptBootcamp();
    const dataScienceCourse = await seedDataSciencePaidCourse();
    await seedWaitlistDemoCourse();
    const htmlCssCourse = await seedCompletedCourseWithCertificate();
    const marketingCourse = await seedBrowsableCatalogueCourse();
    await seedPracticeQuizzes(jsCourse);
    await seedGamificationAndNotifications();
    await seedTestimonialAndWishlistAndContact(marketingCourse);
    await seedLearningPaths({ jsCourse, dataScienceCourse, htmlCssCourse, marketingCourse });

    console.log("\nDemo data seed complete.");
    console.log("Log in as student@gmail.com / instructor@gmail.com / admin@gmail.com (password: 12345678) to see it.");
    await pool.end();
}

run().catch((error) => {
    console.error("Demo data seed failed:", error);
    process.exit(1);
});
