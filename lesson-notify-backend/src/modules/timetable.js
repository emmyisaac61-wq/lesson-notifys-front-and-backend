const { db } = require('../db');

function getLessonsForInstitution(institutionId) {
  return db.prepare('SELECT * FROM lessons WHERE institution_id = ? ORDER BY starts_at ASC').all(institutionId);
}

function getLessonsForUser(userId, institutionId) {
  return db.prepare('SELECT * FROM lessons WHERE user_id = ? AND institution_id = ? ORDER BY starts_at ASC').all(userId, institutionId);
}

function getNextLesson(userId, institutionId, now = new Date()) {
  const lessons = getLessonsForUser(userId, institutionId)
    .filter((lesson) => new Date(lesson.starts_at) >= now)
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
  return lessons[0] || null;
}

function getTodaysLessons(userId, institutionId, date = new Date()) {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  return db.prepare(`
    SELECT * FROM lessons
    WHERE user_id = ? AND institution_id = ? AND starts_at >= ? AND ends_at <= ?
    ORDER BY starts_at ASC
  `).all(userId, institutionId, startOfDay.toISOString(), endOfDay.toISOString());
}

function detectConflicts(institutionId) {
  const lessons = getLessonsForInstitution(institutionId);
  const conflicts = [];

  for (let i = 0; i < lessons.length; i += 1) {
    for (let j = i + 1; j < lessons.length; j += 1) {
      const first = lessons[i];
      const second = lessons[j];
      const startA = new Date(first.starts_at).getTime();
      const endA = new Date(first.ends_at).getTime();
      const startB = new Date(second.starts_at).getTime();
      const endB = new Date(second.ends_at).getTime();

      const sameDay = new Date(first.starts_at).toDateString() === new Date(second.starts_at).toDateString();
      const overlap = startA < endB && startB < endA;

      if (sameDay && overlap) {
        conflicts.push({ id: `${first.id}-${second.id}`, first, second, reason: 'Time overlap detected' });
      }
    }
  }

  return conflicts;
}

module.exports = {
  getLessonsForInstitution,
  getLessonsForUser,
  getNextLesson,
  getTodaysLessons,
  detectConflicts,
};
