import pool from "../../db/pool.js";

export async function createQuestion({ lessonId, courseId, authorId, body }) {
    const [result] = await pool.execute(
        "INSERT INTO lesson_questions (lesson_id, course_id, author_id, body) VALUES (?, ?, ?, ?)",
        [lessonId, courseId, authorId, body]
    );
    return findQuestionById(result.insertId);
}

export async function findQuestionById(id) {
    const [rows] = await pool.execute(
        `SELECT q.*, u.name AS author_name, u.role AS author_role, u.avatar_url AS author_avatar_url
         FROM lesson_questions q
         JOIN users u ON u.id = q.author_id
         WHERE q.id = ? LIMIT 1`,
        [id]
    );
    return rows[0] || null;
}

export async function listQuestionsForLesson(lessonId, { limit, offset }) {
    const [rows] = await pool.execute(
        `SELECT q.*, u.name AS author_name, u.role AS author_role, u.avatar_url AS author_avatar_url
         FROM lesson_questions q
         JOIN users u ON u.id = q.author_id
         WHERE q.lesson_id = ?
         ORDER BY q.created_at DESC
         LIMIT ? OFFSET ?`,
        [lessonId, limit, offset]
    );
    const [countRows] = await pool.execute(
        "SELECT COUNT(*) AS total FROM lesson_questions WHERE lesson_id = ?",
        [lessonId]
    );

    if (rows.length === 0) return { rows: [], total: countRows[0].total };

    const questionIds = rows.map((r) => r.id);
    const placeholders = questionIds.map(() => "?").join(",");
    const [answerRows] = await pool.query(
        `SELECT a.*, u.name AS author_name, u.role AS author_role, u.avatar_url AS author_avatar_url
         FROM lesson_answers a
         JOIN users u ON u.id = a.author_id
         WHERE a.question_id IN (${placeholders})
         ORDER BY a.created_at ASC`,
        questionIds
    );

    const answersByQuestion = new Map();
    for (const answer of answerRows) {
        if (!answersByQuestion.has(answer.question_id)) answersByQuestion.set(answer.question_id, []);
        answersByQuestion.get(answer.question_id).push(answer);
    }

    const withAnswers = rows.map((question) => ({ ...question, answers: answersByQuestion.get(question.id) || [] }));
    return { rows: withAnswers, total: countRows[0].total };
}

export async function deleteQuestion(id) {
    await pool.execute("DELETE FROM lesson_answers WHERE question_id = ?", [id]);
    await pool.execute("DELETE FROM lesson_questions WHERE id = ?", [id]);
}

export async function createAnswer({ questionId, authorId, body }) {
    const [result] = await pool.execute(
        "INSERT INTO lesson_answers (question_id, author_id, body) VALUES (?, ?, ?)",
        [questionId, authorId, body]
    );
    return findAnswerById(result.insertId);
}

export async function findAnswerById(id) {
    const [rows] = await pool.execute(
        `SELECT a.*, u.name AS author_name, u.role AS author_role, u.avatar_url AS author_avatar_url
         FROM lesson_answers a
         JOIN users u ON u.id = a.author_id
         WHERE a.id = ? LIMIT 1`,
        [id]
    );
    return rows[0] || null;
}

export async function deleteAnswer(id) {
    await pool.execute("DELETE FROM lesson_answers WHERE id = ?", [id]);
}

/**
 * Every question (and its answers) across every lesson in a course -
 * app-layer cascade when a course's lessons are deleted, matching the
 * pattern used for quizzes (see courses.controller.js deleteLesson/deleteModule).
 */
export async function deleteAllQuestionsForLesson(lessonId) {
    const [rows] = await pool.execute("SELECT id FROM lesson_questions WHERE lesson_id = ?", [lessonId]);
    if (rows.length === 0) return;
    const ids = rows.map((r) => r.id);
    const placeholders = ids.map(() => "?").join(",");
    await pool.query(`DELETE FROM lesson_answers WHERE question_id IN (${placeholders})`, ids);
    await pool.execute("DELETE FROM lesson_questions WHERE lesson_id = ?", [lessonId]);
}

/**
 * Every question across every course, newest first - the admin moderation
 * feed. Answer count only (not full answer bodies) since this is a list
 * view, not a thread view.
 */
export async function listAllQuestions({ limit, offset, courseId, answered }) {
    const where = [];
    const params = [];
    if (courseId) {
        where.push("q.course_id = ?");
        params.push(courseId);
    }
    if (answered === true) where.push("EXISTS (SELECT 1 FROM lesson_answers a WHERE a.question_id = q.id)");
    else if (answered === false) where.push("NOT EXISTS (SELECT 1 FROM lesson_answers a WHERE a.question_id = q.id)");
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await pool.execute(
        `SELECT q.*, u.name AS author_name, c.title AS course_title, l.title AS lesson_title,
                (SELECT COUNT(*) FROM lesson_answers a WHERE a.question_id = q.id) AS answer_count
         FROM lesson_questions q
         JOIN users u ON u.id = q.author_id
         JOIN courses c ON c.id = q.course_id
         JOIN lessons l ON l.id = q.lesson_id
         ${whereSql}
         ORDER BY q.created_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM lesson_questions q ${whereSql}`, params);
    return { rows, total: countRows[0].total };
}

export async function deleteQuestionsForModule(moduleId) {
    const [lessons] = await pool.execute("SELECT id FROM lessons WHERE module_id = ?", [moduleId]);
    for (const lesson of lessons) {
        await deleteAllQuestionsForLesson(lesson.id);
    }
}
