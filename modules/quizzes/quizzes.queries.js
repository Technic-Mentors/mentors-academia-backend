import pool from "../../db/pool.js";

export async function findQuizByLessonId(lessonId) {
    const [rows] = await pool.execute("SELECT * FROM quizzes WHERE lesson_id = ? LIMIT 1", [lessonId]);
    return rows[0] || null;
}

export async function findQuizById(id) {
    const [rows] = await pool.execute("SELECT * FROM quizzes WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function listQuestionsWithOptions(quizId) {
    const [questions] = await pool.execute(
        "SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY position ASC, id ASC",
        [quizId]
    );
    if (questions.length === 0) return [];

    const questionIds = questions.map((q) => q.id);
    const placeholders = questionIds.map(() => "?").join(",");
    const [options] = await pool.query(
        `SELECT * FROM quiz_options WHERE question_id IN (${placeholders}) ORDER BY position ASC, id ASC`,
        questionIds
    );

    return questions.map((question) => ({
        ...question,
        options: options.filter((option) => option.question_id === question.id)
    }));
}

/**
 * Replaces a quiz's questions/options wholesale - simpler and safer than
 * granular per-question CRUD for a form that always submits the whole quiz
 * at once. Wrapped in a transaction since there's no FK cascade (app-layer
 * cascade, per project convention).
 */
export async function upsertQuiz({ lessonId, courseId, title, passingScore, questions }) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [existingRows] = await connection.execute("SELECT id FROM quizzes WHERE lesson_id = ?", [lessonId]);
        let quizId;
        if (existingRows.length > 0) {
            quizId = existingRows[0].id;
            await connection.execute("UPDATE quizzes SET title = ?, passing_score = ? WHERE id = ?", [title, passingScore, quizId]);
            const [oldQuestions] = await connection.execute("SELECT id FROM quiz_questions WHERE quiz_id = ?", [quizId]);
            if (oldQuestions.length > 0) {
                const oldQuestionIds = oldQuestions.map((q) => q.id);
                const placeholders = oldQuestionIds.map(() => "?").join(",");
                await connection.query(`DELETE FROM quiz_options WHERE question_id IN (${placeholders})`, oldQuestionIds);
                await connection.execute("DELETE FROM quiz_questions WHERE quiz_id = ?", [quizId]);
            }
        } else {
            const [result] = await connection.execute(
                "INSERT INTO quizzes (lesson_id, course_id, title, passing_score) VALUES (?, ?, ?, ?)",
                [lessonId, courseId, title, passingScore]
            );
            quizId = result.insertId;
        }

        for (const [questionIndex, question] of questions.entries()) {
            const [questionResult] = await connection.execute(
                "INSERT INTO quiz_questions (quiz_id, question_text, position) VALUES (?, ?, ?)",
                [quizId, question.text, questionIndex]
            );
            const questionId = questionResult.insertId;
            for (const [optionIndex, option] of question.options.entries()) {
                await connection.execute(
                    "INSERT INTO quiz_options (question_id, option_text, is_correct, explanation, position) VALUES (?, ?, ?, ?, ?)",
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

async function deleteQuizCascade(quizId) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [questions] = await connection.execute("SELECT id FROM quiz_questions WHERE quiz_id = ?", [quizId]);
        if (questions.length > 0) {
            const questionIds = questions.map((q) => q.id);
            const placeholders = questionIds.map(() => "?").join(",");
            await connection.query(`DELETE FROM quiz_options WHERE question_id IN (${placeholders})`, questionIds);
            await connection.execute("DELETE FROM quiz_questions WHERE quiz_id = ?", [quizId]);
        }
        await connection.execute("DELETE FROM quiz_attempts WHERE quiz_id = ?", [quizId]);
        await connection.execute("DELETE FROM quizzes WHERE id = ?", [quizId]);
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

export async function deleteQuizForLesson(lessonId) {
    const quiz = await findQuizByLessonId(lessonId);
    if (!quiz) return;
    await deleteQuizCascade(quiz.id);
}

export async function deleteQuizzesForModule(moduleId) {
    const [lessons] = await pool.execute("SELECT id FROM lessons WHERE module_id = ?", [moduleId]);
    for (const lesson of lessons) {
        await deleteQuizForLesson(lesson.id);
    }
}

export async function recordAttempt({ quizId, studentId, score, passed }) {
    const [result] = await pool.execute(
        "INSERT INTO quiz_attempts (quiz_id, student_id, score, passed) VALUES (?, ?, ?, ?)",
        [quizId, studentId, score, passed ? 1 : 0]
    );
    const [rows] = await pool.execute("SELECT * FROM quiz_attempts WHERE id = ?", [result.insertId]);
    return rows[0];
}

export async function listAttemptsForStudent(quizId, studentId) {
    const [rows] = await pool.execute(
        "SELECT * FROM quiz_attempts WHERE quiz_id = ? AND student_id = ? ORDER BY submitted_at DESC",
        [quizId, studentId]
    );
    return rows;
}

export async function getBestAttempt(quizId, studentId) {
    const [rows] = await pool.execute(
        "SELECT * FROM quiz_attempts WHERE quiz_id = ? AND student_id = ? ORDER BY score DESC, submitted_at DESC LIMIT 1",
        [quizId, studentId]
    );
    return rows[0] || null;
}

export async function hasPassed(quizId, studentId) {
    const [rows] = await pool.execute(
        "SELECT id FROM quiz_attempts WHERE quiz_id = ? AND student_id = ? AND passed = 1 LIMIT 1",
        [quizId, studentId]
    );
    return rows.length > 0;
}

export async function allQuizzesPassedForCourse(courseId, studentId) {
    const [quizzes] = await pool.execute("SELECT id FROM quizzes WHERE course_id = ?", [courseId]);
    for (const quiz of quizzes) {
        if (!(await hasPassed(quiz.id, studentId))) return false;
    }
    return true;
}
