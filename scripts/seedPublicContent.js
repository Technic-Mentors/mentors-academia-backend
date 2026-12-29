import bcrypt from "bcrypt";
import dotenv from "dotenv";
import pool from "../db/pool.js";
import { getDefaultCourseThumbnailUrl } from "../utils/fileUrl.js";

dotenv.config();

/**
 * One-time, explicitly-run seed for the public website's real content:
 * default course thumbnail backfill, FAQs, and a small set of genuinely
 * published instructors/courses so the site isn't empty. No fake reviews,
 * ratings, or enrollments are created - those stay real-data-only.
 * Run with: npm run seed:public
 */

async function backfillDefaultThumbnails() {
    const defaultUrl = getDefaultCourseThumbnailUrl();
    const [result] = await pool.execute(
        "UPDATE courses SET thumbnail_url = ? WHERE thumbnail_url IS NULL",
        [defaultUrl]
    );
    console.log(`Backfilled default thumbnail on ${result.affectedRows} course(s).`);
}

const FAQS = [
    {
        category: "Getting started",
        question: "How do I enroll in a course?",
        answer:
            "Create a free account, browse the course catalogue, and click Enroll on any published course. Some courses approve enrollment instantly; others require a brief instructor review."
    },
    {
        category: "Getting started",
        question: "Is Mentors Academia free to use?",
        answer:
            "Creating an account and browsing the catalogue is free. Individual course pricing, where applicable, is shown on the course page."
    },
    {
        category: "Courses",
        question: "Can I track my progress through a course?",
        answer:
            "Yes. Every lesson you complete updates your course progress bar, and your dashboard shows exactly how far along you are in each enrolled course."
    },
    {
        category: "Courses",
        question: "Do I get a certificate when I finish a course?",
        answer:
            "Once you complete every published lesson in a course, your instructor can issue a certificate of completion, which appears in your account for download at any time."
    },
    {
        category: "Instructors",
        question: "How do I become an instructor?",
        answer:
            "From your student dashboard, open \"Become an Instructor\" and submit your qualifications, experience, and a short bio. An admin reviews every application before approval."
    },
    {
        category: "Instructors",
        question: "What can instructors do on the platform?",
        answer:
            "Approved instructors can create courses, build a curriculum of modules and lessons, assign and grade tasks, and issue certificates to students who complete their courses."
    },
    {
        category: "Account",
        question: "I forgot my password. What do I do?",
        answer:
            "Use the \"Forgot password\" link on the sign-in page. We'll email you a secure, time-limited link to set a new password."
    },
    {
        category: "Account",
        question: "Can I update my profile information?",
        answer:
            "Yes, you can update your name, phone number, and profile photo at any time from your account's Profile page."
    },
    {
        category: "Support",
        question: "How do I contact support?",
        answer:
            "Use the Contact page to send us a message. We review every message and respond as soon as we can."
    },
    {
        category: "Support",
        question: "A lesson video or file isn't loading. What should I do?",
        answer:
            "Try refreshing the page first. If the problem continues, let us know through the Contact page with the course name and lesson so we can look into it."
    }
];

async function seedFaqs() {
    const [[{ total }]] = await pool.query("SELECT COUNT(*) AS total FROM faqs");
    if (total > 0) {
        console.log(`FAQs already seeded (${total} rows), skipping.`);
        return;
    }

    for (let i = 0; i < FAQS.length; i++) {
        const faq = FAQS[i];
        await pool.execute(
            "INSERT INTO faqs (question, answer, category, position) VALUES (?, ?, ?, ?)",
            [faq.question, faq.answer, faq.category, i]
        );
    }
    console.log(`Seeded ${FAQS.length} FAQs.`);
}

async function getOrCreateInstructor({ name, email, qualification, experience, expertise, bio }) {
    const [[existingUser]] = await pool.query("SELECT id FROM users WHERE email = ?", [email]);
    let userId;

    if (existingUser) {
        userId = existingUser.id;
    } else {
        const passwordHash = await bcrypt.hash("Password123!", 10);
        const [result] = await pool.execute(
            `INSERT INTO users (name, email, password_hash, role, status, email_verified_at)
             VALUES (?, ?, ?, 'instructor', 'active', NOW())`,
            [name, email, passwordHash]
        );
        userId = result.insertId;
        console.log(`Created instructor user: ${email} (password: Password123!)`);
    }

    const [[existingProfile]] = await pool.query(
        "SELECT id FROM instructor_profiles WHERE user_id = ?",
        [userId]
    );
    if (!existingProfile) {
        await pool.execute(
            `INSERT INTO instructor_profiles (user_id, qualification, experience, expertise, bio, status, reviewed_at)
             VALUES (?, ?, ?, ?, ?, 'approved', NOW())`,
            [userId, qualification, experience, expertise, bio]
        );
    }

    return userId;
}

async function getCategoryId(name) {
    const [[category]] = await pool.query("SELECT id FROM categories WHERE name = ?", [name]);
    if (!category) throw new Error(`Category "${name}" not found - run \`npm run seed\` first.`);
    return category.id;
}

async function createCourseIfMissing(course) {
    const [[existing]] = await pool.query("SELECT id FROM courses WHERE title = ?", [course.title]);
    if (existing) {
        console.log(`Course "${course.title}" already exists, skipping.`);
        return;
    }

    const slug = course.title
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

    const categoryId = await getCategoryId(course.category);

    const [result] = await pool.execute(
        `INSERT INTO courses
            (title, slug, instructor_id, category_id, level, duration_text, description,
             outcomes, prerequisites, target_audience, thumbnail_url, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')`,
        [
            course.title,
            slug,
            course.instructorId,
            categoryId,
            course.level,
            course.durationText,
            course.description,
            JSON.stringify(course.outcomes),
            JSON.stringify(course.prerequisites),
            JSON.stringify(course.targetAudience),
            getDefaultCourseThumbnailUrl()
        ]
    );
    const courseId = result.insertId;

    for (const [moduleIndex, module] of course.modules.entries()) {
        const [moduleResult] = await pool.execute(
            "INSERT INTO course_modules (course_id, title, position) VALUES (?, ?, ?)",
            [courseId, module.title, moduleIndex]
        );
        const moduleId = moduleResult.insertId;

        for (const [lessonIndex, lesson] of module.lessons.entries()) {
            await pool.execute(
                `INSERT INTO lessons (module_id, course_id, title, description, content_type, video_url, position, status)
                 VALUES (?, ?, ?, ?, 'video', ?, ?, 'published')`,
                [moduleId, courseId, lesson.title, lesson.description, lesson.videoUrl || null, lessonIndex]
            );
        }
    }

    console.log(`Created course "${course.title}" with ${course.modules.length} module(s).`);
}

async function seedInstructorsAndCourses() {
    const sarahId = await getOrCreateInstructor({
        name: "Sarah Mitchell",
        email: "sarah.mitchell@mentorsacademia.local",
        qualification: "MSc Computer Science",
        experience: "8 years in frontend engineering and web architecture",
        expertise: "Web Development, React, UI Engineering",
        bio: "Sarah is a senior frontend engineer who has spent the last eight years building and scaling production web applications. She focuses on teaching practical, job-ready development skills."
    });

    const ahmedId = await getOrCreateInstructor({
        name: "Ahmed Raza",
        email: "ahmed.raza@mentorsacademia.local",
        qualification: "MS Data Science",
        experience: "6 years in applied data science and analytics",
        expertise: "Data Science, Python, Machine Learning",
        bio: "Ahmed is a data scientist specializing in applied machine learning and analytics for business decision-making. He teaches with a strong focus on real-world datasets and practical problem-solving."
    });

    await createCourseIfMissing({
        title: "Modern JavaScript Fundamentals",
        category: "Web Development",
        level: "beginner",
        durationText: "4 weeks",
        description:
            "A hands-on introduction to modern JavaScript (ES6+) - the language behind nearly every website. You'll learn variables, functions, arrays, objects, asynchronous code, and the DOM, building small practical exercises along the way.",
        outcomes: [
            "Write clean, modern JavaScript using ES6+ syntax",
            "Work confidently with arrays, objects, and functions",
            "Understand asynchronous JavaScript with promises and async/await",
            "Manipulate the DOM to build interactive web pages"
        ],
        prerequisites: ["Basic understanding of HTML and CSS"],
        targetAudience: ["Beginner web developers", "Students new to programming"],
        instructorId: sarahId,
        modules: [
            {
                title: "JavaScript Basics",
                lessons: [
                    { title: "Variables, Data Types, and Operators", description: "Core building blocks of JavaScript.", videoUrl: "https://www.youtube.com/watch?v=PkZNo7MFNFg" },
                    { title: "Functions and Scope", description: "Writing reusable, well-scoped functions." }
                ]
            },
            {
                title: "Working with the DOM",
                lessons: [
                    { title: "Selecting and Updating Elements", description: "Making pages interactive with the DOM API." }
                ]
            }
        ]
    });

    await createCourseIfMissing({
        title: "React for Professional Web Development",
        category: "Web Development",
        level: "intermediate",
        durationText: "6 weeks",
        description:
            "Learn to build real, maintainable user interfaces with React. This course covers components, hooks, state management, and connecting to real APIs, with an emphasis on patterns used in production codebases.",
        outcomes: [
            "Build component-based user interfaces with React",
            "Manage state with hooks including useState and useEffect",
            "Fetch and display data from a REST API",
            "Structure a React project for maintainability"
        ],
        prerequisites: ["Modern JavaScript Fundamentals or equivalent experience"],
        targetAudience: ["Web developers moving into React", "Frontend engineers"],
        instructorId: sarahId,
        modules: [
            {
                title: "React Foundations",
                lessons: [
                    { title: "Components and Props", description: "The building blocks of a React application.", videoUrl: "https://www.youtube.com/watch?v=bMknfKXIFA8" },
                    { title: "State and Event Handling", description: "Making components interactive." }
                ]
            }
        ]
    });

    await createCourseIfMissing({
        title: "UI/UX Design Principles for Developers",
        category: "Design",
        level: "beginner",
        durationText: "3 weeks",
        description:
            "A practical design course built for developers who want to create better-looking, more usable interfaces without becoming full-time designers. Covers layout, color, typography, and usability basics.",
        outcomes: [
            "Apply core layout and visual hierarchy principles",
            "Choose accessible, cohesive color palettes",
            "Design clear, usable forms and navigation",
            "Critique and improve an existing interface"
        ],
        prerequisites: [],
        targetAudience: ["Developers who want stronger design instincts", "Early-career designers"],
        instructorId: sarahId,
        modules: [
            {
                title: "Design Foundations",
                lessons: [
                    { title: "Layout and Visual Hierarchy", description: "Guiding the user's eye through a page." }
                ]
            }
        ]
    });

    await createCourseIfMissing({
        title: "Python for Data Analysis",
        category: "Data Science",
        level: "beginner",
        durationText: "5 weeks",
        description:
            "Learn to analyze real datasets using Python, pandas, and NumPy. By the end of this course you'll be able to clean, explore, and visualize data to answer practical business questions.",
        outcomes: [
            "Read, clean, and transform data with pandas",
            "Perform exploratory data analysis",
            "Create clear data visualizations",
            "Draw and communicate insights from a dataset"
        ],
        prerequisites: ["Basic programming knowledge helpful but not required"],
        targetAudience: ["Aspiring data analysts", "Professionals adding data skills"],
        instructorId: ahmedId,
        modules: [
            {
                title: "Python and pandas Basics",
                lessons: [
                    { title: "Loading and Exploring Data", description: "Getting a dataset into pandas and understanding its shape.", videoUrl: "https://www.youtube.com/watch?v=rfscVS0vtbw" },
                    { title: "Cleaning Messy Data", description: "Handling missing values and inconsistent formatting." }
                ]
            }
        ]
    });

    await createCourseIfMissing({
        title: "Introduction to Machine Learning",
        category: "Data Science",
        level: "intermediate",
        durationText: "7 weeks",
        description:
            "A practical, example-driven introduction to machine learning concepts and workflows. Covers supervised learning, model evaluation, and how to apply common algorithms to real datasets using scikit-learn.",
        outcomes: [
            "Understand core machine learning concepts and terminology",
            "Train and evaluate classification and regression models",
            "Apply common algorithms using scikit-learn",
            "Avoid common pitfalls like overfitting and data leakage"
        ],
        prerequisites: ["Python for Data Analysis or equivalent experience"],
        targetAudience: ["Data analysts moving into machine learning", "Developers exploring ML"],
        instructorId: ahmedId,
        modules: [
            {
                title: "Supervised Learning Basics",
                lessons: [
                    { title: "Regression vs. Classification", description: "Choosing the right type of model for a problem." }
                ]
            }
        ]
    });

    await createCourseIfMissing({
        title: "Effective Business Communication",
        category: "Business",
        level: "beginner",
        durationText: "2 weeks",
        description:
            "Practical techniques for writing clearer emails, running better meetings, and communicating with confidence at work. Designed for professionals at any career stage.",
        outcomes: [
            "Write clear, professional emails and messages",
            "Structure and run effective meetings",
            "Give and receive constructive feedback",
            "Communicate confidently in professional settings"
        ],
        prerequisites: [],
        targetAudience: ["Early-career professionals", "Anyone wanting sharper workplace communication"],
        instructorId: ahmedId,
        modules: [
            {
                title: "Written Communication",
                lessons: [
                    { title: "Writing Clear, Professional Emails", description: "Getting your point across concisely." }
                ]
            }
        ]
    });

    await createCourseIfMissing({
        title: "Productivity and Time Management for Professionals",
        category: "Personal Development",
        level: "beginner",
        durationText: "2 weeks",
        description:
            "A practical course on managing your time, priorities, and focus at work. Learn planning techniques you can start using immediately, without unrealistic productivity hacks.",
        outcomes: [
            "Prioritize tasks using a simple, repeatable system",
            "Reduce time lost to distractions and context-switching",
            "Plan a realistic weekly schedule",
            "Build sustainable work habits"
        ],
        prerequisites: [],
        targetAudience: ["Working professionals", "Students balancing multiple responsibilities"],
        instructorId: ahmedId,
        modules: [
            {
                title: "Foundations of Productivity",
                lessons: [
                    { title: "Prioritizing What Matters", description: "A simple framework for deciding what to work on." }
                ]
            }
        ]
    });
}

async function run() {
    await backfillDefaultThumbnails();
    await seedFaqs();
    await seedInstructorsAndCourses();
    await pool.end();
}

run().catch((error) => {
    console.error("Public content seed failed:", error);
    process.exit(1);
});
