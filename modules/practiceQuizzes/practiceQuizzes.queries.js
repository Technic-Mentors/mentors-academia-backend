import pool from "../../db/pool.js";

export async function listAvailable({ kind, categoryId, courseId }) {
    const where = ["pq.kind = ?"];
    const params = [kind];
    if (categoryId) {
        where.push("pq.category_id = ?");
        params.push(categoryId);
    }
    if (courseId) {
        where.push("pq.course_id = ?");
        params.push(courseId);
    }
    const [rows] = await pool.execute(
        `SELECT pq.*, cat.name AS category_name, c.title AS course_title,
                (SELECT COUNT(*) FROM practice_quiz_questions q WHERE q.quiz_id = pq.id) AS question_count
         FROM practice_quizzes pq
         LEFT JOIN categories cat ON cat.id = pq.category_id
         LEFT JOIN courses c ON c.id = pq.course_id
         WHERE ${where.join(" AND ")}
         ORDER BY pq.created_at DESC`,
        params
    );
    return rows;
}

export async function findById(id) {
    const [rows] = await pool.execute("SELECT * FROM practice_quizzes WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function listQuestionsWithOptions(quizId) {
    const [questions] = await pool.execute(
        "SELECT * FROM practice_quiz_questions WHERE quiz_id = ? ORDER BY position ASC, id ASC",
        [quizId]
    );
    if (questions.length === 0) return [];

    const questionIds = questions.map((q) => q.id);
    const placeholders = questionIds.map(() => "?").join(",");
    const [options] = await pool.query(
        `SELECT * FROM practice_quiz_options WHERE question_id IN (${placeholders}) ORDER BY position ASC, id ASC`,
        questionIds
    );

    return questions.map((question) => ({
        ...question,
        options: options.filter((option) => option.question_id === question.id)
    }));
}

export async function create({ kind, categoryId, courseId, title, description, createdBy, questions }) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [result] = await connection.execute(
            "INSERT INTO practice_quizzes (kind, category_id, course_id, title, description, created_by) VALUES (?, ?, ?, ?, ?, ?)",
            [kind, categoryId || null, courseId || null, title, description || null, createdBy]
        );
        const quizId = result.insertId;

        for (const [questionIndex, question] of questions.entries()) {
            const [questionResult] = await connection.execute(
                "INSERT INTO practice_quiz_questions (quiz_id, question_text, position) VALUES (?, ?, ?)",
                [quizId, question.text, questionIndex]
            );
            const questionId = questionResult.insertId;
            for (const [optionIndex, option] of question.options.entries()) {
                await connection.execute(
                    "INSERT INTO practice_quiz_options (question_id, option_text, is_correct, explanation, position) VALUES (?, ?, ?, ?, ?)",
                    [questionId, option.text, option.isCorrect ? 1 : 0, option.explanation || null, optionIndex]
                );
            }
        }

        await connection.commit();
        return quizId;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

export async function deleteCascade(quizId) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [questions] = await connection.execute("SELECT id FROM practice_quiz_questions WHERE quiz_id = ?", [quizId]);
        if (questions.length > 0) {
            const questionIds = questions.map((q) => q.id);
            const placeholders = questionIds.map(() => "?").join(",");
            await connection.query(`DELETE FROM practice_quiz_options WHERE question_id IN (${placeholders})`, questionIds);
            await connection.execute("DELETE FROM practice_quiz_questions WHERE quiz_id = ?", [quizId]);
        }
        await connection.execute("DELETE FROM practice_quiz_attempts WHERE quiz_id = ?", [quizId]);
        await connection.execute("DELETE FROM practice_quizzes WHERE id = ?", [quizId]);
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

export async function recordAttempt({ quizId, studentId, score }) {
    const [result] = await pool.execute(
        "INSERT INTO practice_quiz_attempts (quiz_id, student_id, score) VALUES (?, ?, ?)",
        [quizId, studentId, score]
    );
    const [rows] = await pool.execute("SELECT * FROM practice_quiz_attempts WHERE id = ?", [result.insertId]);
    return rows[0];
}

export async function listAttemptsForStudent(quizId, studentId) {
    const [rows] = await pool.execute(
        "SELECT * FROM practice_quiz_attempts WHERE quiz_id = ? AND student_id = ? ORDER BY submitted_at DESC",
        [quizId, studentId]
    );
    return rows;
}
