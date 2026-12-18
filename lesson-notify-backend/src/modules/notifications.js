const { db } = require('../db');

function listNotificationsForUser(userId, institutionId) {
  return db.prepare(`
    SELECT * FROM notifications
    WHERE user_id = ? AND institution_id = ?
    ORDER BY scheduled_for ASC
  `).all(userId, institutionId);
}

function ensureNotificationExists({ id, institutionId, userId, type, channel, message, scheduledFor, dedupeKey }) {
  const found = db.prepare('SELECT * FROM notifications WHERE dedupe_key = ? AND user_id = ?').get(dedupeKey, userId);
  if (found) {
    return found;
  }

  db.prepare(`
    INSERT INTO notifications (id, institution_id, user_id, type, channel, status, scheduled_for, message, dedupe_key)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, institutionId, userId, type, channel, 'pending', scheduledFor, message, dedupeKey);

  return db.prepare('SELECT * FROM notifications WHERE id = ?').get(id);
}

function generateUpcomingRemindersForUser(userId, institutionId) {
  const lessons = db.prepare(`
    SELECT * FROM lessons
    WHERE user_id = ? AND institution_id = ? AND starts_at >= ?
    ORDER BY starts_at ASC
    LIMIT 3
  `).all(userId, institutionId, new Date().toISOString());

  const newNotifications = [];

  for (const lesson of lessons) {
    const reference = `${userId}|${institutionId}|upcoming_lesson|${lesson.id}`;
    const scheduled = new Date(new Date(lesson.starts_at).getTime() - 30 * 60 * 1000).toISOString();
    const message = `Your ${lesson.subject} lesson starts in 30 minutes in room ${lesson.room}.`;
    const created = ensureNotificationExists({
      id: `reminder-${lesson.id}`,
      institutionId,
      userId,
      type: 'upcoming_lesson',
      channel: 'in-app',
      message,
      scheduledFor: scheduled,
      dedupeKey: reference,
    });
    newNotifications.push(created);
  }

  return newNotifications;
}

module.exports = {
  listNotificationsForUser,
  ensureNotificationExists,
  generateUpcomingRemindersForUser,
};
