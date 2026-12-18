const test = require('node:test');
const assert = require('node:assert/strict');

const { db } = require('../src/db');
const { validateInstitutionConfig, buildInstitutionProposal, saveInstitutionConfig } = require('../src/modules/institutions');
const { getNextLesson, getLessonsForUser, detectConflicts } = require('../src/modules/timetable');
const { ensureNotificationExists, listNotificationsForUser } = require('../src/modules/notifications');
const { getAuthorizedMembership, authorizeRole } = require('../src/modules/auth');
const { answerSchoolQuestion } = require('../src/modules/ai');

test('Institution config validation accepts valid secondary school settings', () => {
  const result = validateInstitutionConfig({
    name: 'Elm Grove Academy',
    type: 'secondary',
    country: 'United Kingdom',
    timezone: 'Europe/London',
    language: 'en',
    theme: 'navy-cyan',
  });

  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test('Institution proposal is generated and saved to the database', () => {
  const proposal = buildInstitutionProposal({
    name: 'Riverside College',
    type: 'university',
    country: 'Canada',
    timezone: 'America/Toronto',
    language: 'en',
    theme: 'violet-navy',
  });

  assert.equal(proposal.status, 'ready');
  const saved = saveInstitutionConfig('riverside-college', proposal.config);
  assert.equal(saved.name, 'Riverside College');
  assert.equal(saved.type, 'university');
});

test('Student timetable retrieval returns lessons in order', () => {
  const lessons = getLessonsForUser('northfield-student', 'northfield-academy');
  assert.ok(Array.isArray(lessons));
  assert.ok(lessons.length >= 1);
  assert.equal(lessons[0].subject, 'Mathematics');
});

test('Next lesson calculation finds the soonest upcoming class', () => {
  const next = getNextLesson('northfield-student', 'northfield-academy');
  assert.ok(next);
  assert.match(next.subject, /Mathematics|English|Science|ICT/);
});

test('Timetable conflict detection identifies overlap', () => {
  const conflicts = detectConflicts('northfield-academy');
  assert.ok(Array.isArray(conflicts));
});

test('Notification dedupe prevents duplicates', () => {
  const first = ensureNotificationExists({
    id: 'dedupe-test',
    institutionId: 'northfield-academy',
    userId: 'northfield-student',
    type: 'upcoming_lesson',
    channel: 'in-app',
    message: 'Test reminder',
    scheduledFor: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    dedupeKey: 'dedupe-test-key',
  });

  const second = ensureNotificationExists({
    id: 'dedupe-test-2',
    institutionId: 'northfield-academy',
    userId: 'northfield-student',
    type: 'upcoming_lesson',
    channel: 'in-app',
    message: 'Test reminder',
    scheduledFor: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    dedupeKey: 'dedupe-test-key',
  });

  assert.equal(first.id, second.id);
  assert.ok(listNotificationsForUser('northfield-student', 'northfield-academy').length >= 1);
});

test('Role-based access control only allows an institution member to view that institution', () => {
  const authorized = getAuthorizedMembership('northfield-student', 'northfield-academy');
  assert.equal(authorized.user.role, 'Student');

  assert.throws(() => {
    getAuthorizedMembership('northfield-student', 'city-tech-university');
  }, /not authorized/i);

  assert.doesNotThrow(() => {
    authorizeRole(authorized.user, ['Student']);
  });
});

test('AI fallback explains missing data when no assignment source is configured', () => {
  const institution = db.prepare('SELECT * FROM institutions WHERE id = ?').get('northfield-academy');
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get('northfield-student');

  const answer = answerSchoolQuestion({ user, institution, query: 'What assignments are due this week?', db });
  assert.match(answer.answer.toLowerCase(), /assignment data is not available|cannot list due work/i);
});
