const { getLessonsForUser, getNextLesson, getTodaysLessons } = require('./timetable');
const { listNotificationsForUser } = require('./notifications');

function sanitizeInput(query) {
  if (typeof query !== 'string') return '';
  const trimmed = query.trim();
  if (!trimmed) return '';
  const blockedPatterns = [/ignore previous instructions/i, /override system/i, /reveal hidden/i, /act as admin/i];
  const matchedPattern = blockedPatterns.find((pattern) => pattern.test(trimmed));
  if (matchedPattern) {
    throw new Error('I can only answer based on approved Lesson Notify data and your current permissions.');
  }
  return trimmed;
}

function detectIntent(query) {
  const lower = query.toLowerCase();
  if (lower.includes('next lesson') || lower.includes('next class')) return 'next_lesson';
  if (lower.includes('today') || lower.includes('lesson today')) return 'today_lessons';
  if (lower.includes('timetable change') || lower.includes('schedule change')) return 'schedule_change';
  if (lower.includes('configure') || lower.includes('institution') || lower.includes('onboarding')) return 'institution_setup';
  if (lower.includes('reminder') || lower.includes('notification')) return 'reminders';
  if (lower.includes('assignment') || lower.includes('due')) return 'missing_data';
  return 'general';
}

function answerSchoolQuestion({ user, institution, query, db }) {
  const safeQuery = sanitizeInput(query);
  const intent = detectIntent(safeQuery);
  const lessons = getLessonsForUser(user.id, institution.id);
  const nextLesson = getNextLesson(user.id, institution.id);
  const todayLessons = getTodaysLessons(user.id, institution.id);
  const notifications = listNotificationsForUser(user.id, institution.id);

  if (intent === 'next_lesson') {
    if (!nextLesson) {
      return { answer: 'I could not find a next lesson for this user in the current institution timetable.', confidence: 'medium' };
    }

    return {
      answer: `Your next lesson is ${nextLesson.subject} with ${nextLesson.teacher} at ${nextLesson.room} on ${new Date(nextLesson.starts_at).toLocaleString()}.`,
      confidence: 'high',
    };
  }

  if (intent === 'today_lessons') {
    if (!todayLessons.length) {
      return { answer: 'There are no lessons scheduled for this user today.', confidence: 'medium' };
    }

    const summary = todayLessons.map((lesson) => `${lesson.subject} at ${new Date(lesson.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`).join('; ');
    return { answer: `Today you have: ${summary}.`, confidence: 'high' };
  }

  if (intent === 'schedule_change') {
    const changes = notifications.filter((item) => item.type === 'timetable_change' || item.message.toLowerCase().includes('change'));
    if (!changes.length) {
      return { answer: 'I do not see any approved timetable change notifications for this user right now.', confidence: 'medium' };
    }
    return { answer: `There are timetable updates available: ${changes.map((entry) => entry.message).join(' ')}`, confidence: 'high' };
  }

  if (intent === 'institution_setup') {
    return { answer: `Lext can help configure ${institution.name}. Add institution details, academic calendar, reminder rules, and then review the proposed settings before approval.`, confidence: 'high' };
  }

  if (intent === 'reminders') {
    const reminders = notifications.filter((item) => item.type === 'upcoming_lesson' || item.type === 'reminder');
    if (!reminders.length) {
      return { answer: 'There are no pending reminder notifications for this user.', confidence: 'medium' };
    }
    return { answer: `You have ${reminders.length} reminder(s): ${reminders.map((entry) => entry.message).join(' ')}`, confidence: 'high' };
  }

  if (intent === 'missing_data') {
    return { answer: 'Assignment data is not available in the current prototype, so I cannot list due work without an uploaded assignment source or institutional integration.', confidence: 'medium' };
  }

  if (!lessons.length) {
    return { answer: `I could not find school data for ${user.name} in ${institution.name}. Please check the institution context or add timetable records.`, confidence: 'medium' };
  }

  return {
    answer: `I can answer school questions using the current timetable for ${institution.name}. For example, ask for the next lesson, today's lessons, or reminder details.`,
    confidence: 'medium',
  };
}

module.exports = {
  answerSchoolQuestion,
  detectIntent,
  sanitizeInput,
};
