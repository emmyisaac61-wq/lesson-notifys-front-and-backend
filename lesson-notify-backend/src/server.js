const express = require('express');
const path = require('path');
const { port } = require('./config');
const { db } = require('./db');
const { getAuthorizedMembership, authorizeRole } = require('./modules/auth');
const { buildInstitutionProposal, listInstitutions, saveInstitutionConfig, validateInstitutionConfig } = require('./modules/institutions');
const { getLessonsForUser, getNextLesson, getTodaysLessons, detectConflicts } = require('./modules/timetable');
const { listNotificationsForUser, generateUpcomingRemindersForUser } = require('./modules/notifications');
const { answerSchoolQuestion } = require('./modules/ai');
const { listUsersForInstitution, getDefaultUserForInstitution, updateUserPreferences } = require('./modules/users');

const DEFAULT_PASSWORD = 'LessonNotify123!';

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    || 'workspace';
}

function normalizeRoleForApp(value) {
  const role = String(value || '').toLowerCase();
  if (['admin', 'super administrator', 'institution administrator', 'facility administrator', 'owner'].includes(role)) {
    return 'admin';
  }
  if (['teacher', 'faculty instructor', 'lecturer', 'instructor'].includes(role)) {
    return 'teacher';
  }
  return 'student';
}

function normalizeRoleForDb(value) {
  const role = String(value || '').toLowerCase();
  if (['admin', 'super administrator', 'institution administrator', 'facility administrator', 'owner'].includes(role)) {
    return 'Super Administrator';
  }
  if (['teacher', 'faculty instructor', 'lecturer', 'instructor'].includes(role)) {
    return 'Teacher';
  }
  return 'Student';
}

function createTokenForUser(user) {
  return `ln-${slugify(user.id || user.email || 'user')}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function findUserByEmail(email) {
  const normalizedEmail = String(email || '').trim();
  if (!normalizedEmail) return null;
  return db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(normalizedEmail) || null;
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.post('/api/auth/signin', (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const user = findUserByEmail(email);
  if (!user) {
    return res.status(401).json({ error: 'No account was found for that email.' });
  }

  const savedPassword = user.password || DEFAULT_PASSWORD;
  if (savedPassword !== password) {
    return res.status(401).json({ error: 'Incorrect password.' });
  }

  const institution = db.prepare('SELECT * FROM institutions WHERE id = ?').get(user.institution_id);
  const payload = {
    token: createTokenForUser(user),
    userId: user.id,
    name: user.name,
    email: user.email,
    role: normalizeRoleForApp(user.role),
    school_id: user.institution_id,
    institution_id: user.institution_id,
    institution_name: institution ? institution.name : user.institution_id,
  };

  res.json(payload);
});

app.post('/api/auth/signup', (req, res) => {
  const { email, password, name, role, phone, school_name } = req.body || {};

  if (!email || !password || !name || !school_name) {
    return res.status(400).json({ error: 'Name, email, password, and institution name are required.' });
  }

  if (findUserByEmail(email)) {
    return res.status(409).json({ error: 'An account already exists for that email.' });
  }

  const institutionId = slugify(school_name);
  let institution = db.prepare('SELECT * FROM institutions WHERE id = ?').get(institutionId);
  if (!institution) {
    institution = {
      id: institutionId,
      name: school_name,
      type: 'secondary',
      country: 'Nigeria',
      timezone: 'Africa/Lagos',
      language: 'en',
      theme: 'navy-cyan',
      status: 'approved',
      config: JSON.stringify({
        institutionType: 'secondary',
        academicYear: '2026/27',
        terms: 3,
        reminderPolicy: { defaultWindowMinutes: 30, channels: ['in-app'] },
        calendar: { weekStartsOn: 'Monday' },
      }),
    };
    db.prepare(`
      INSERT INTO institutions (id, name, type, country, timezone, language, theme, status, config)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      institution.id,
      institution.name,
      institution.type,
      institution.country,
      institution.timezone,
      institution.language,
      institution.theme,
      institution.status,
      institution.config,
    );
  }

  const dbRole = normalizeRoleForDb(role);
  const userId = `user-${slugify(name)}-${Date.now()}`;
  db.prepare(`
    INSERT INTO users (id, institution_id, name, role, email, phone, password, permissions, preferences)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    userId,
    institution.id,
    name,
    dbRole,
    email,
    phone || '',
    password,
    JSON.stringify({ viewOwnSchedule: true, viewOwnNotifications: true }),
    JSON.stringify({ language: 'en', reminderWindowMinutes: 30 }),
  );

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  res.status(201).json({
    token: createTokenForUser(user),
    userId: user.id,
    name: user.name,
    email: user.email,
    role: normalizeRoleForApp(user.role),
    school_id: user.institution_id,
    institution_id: user.institution_id,
    institution_name: institution.name,
  });
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'Lext API', timestamp: new Date().toISOString() });
});

app.get('/api/institutions', (req, res) => {
  const institutions = listInstitutions();
  res.json({ institutions });
});

app.get('/api/context', (req, res) => {
  const institutionId = req.query.institutionId || 'northfield-academy';
  const institution = db.prepare('SELECT * FROM institutions WHERE id = ?').get(institutionId);
  if (!institution) {
    return res.status(404).json({ error: 'Institution not found.' });
  }

  const users = listUsersForInstitution(institutionId);
  const userId = req.query.userId || (users[0] ? users[0].id : null);
  const user = userId ? db.prepare('SELECT * FROM users WHERE id = ? AND institution_id = ?').get(userId, institutionId) : null;

  res.json({
    institution,
    users,
    user,
    defaultUserId: userId,
  });
});

app.get('/api/users', (req, res) => {
  const { institutionId, userId } = req.query;

  try {
    const { user } = getAuthorizedMembership(userId || 'northfield-student', institutionId || 'northfield-academy');
    authorizeRole(user, ['Super Administrator', 'Institution Administrator', 'Teacher', 'Student']);
    const users = listUsersForInstitution(institutionId || user.institution_id);
    res.json({ users });
  } catch (error) {
    res.status(403).json({ error: error.message });
  }
});

app.post('/api/institutions/onboarding', (req, res) => {
  const proposal = buildInstitutionProposal(req.body || {});
  res.json(proposal);
});

app.post('/api/institutions/:institutionId/approve', (req, res) => {
  try {
    const { institutionId } = req.params;
    const { userId, config } = req.body || {};
    const { user } = getAuthorizedMembership(userId, institutionId);
    authorizeRole(user, ['Super Administrator', 'Institution Administrator']);

    const validation = validateInstitutionConfig(config || {});
    if (!validation.valid) {
      return res.status(400).json({ error: validation.errors.join(' '), missing: validation.missing });
    }

    const saved = saveInstitutionConfig(institutionId, config || {});
    res.json({ status: 'approved', institution: saved, validation });
  } catch (error) {
    res.status(403).json({ error: error.message });
  }
});

app.get('/api/timetable', (req, res) => {
  const { institutionId, userId } = req.query;
  if (!institutionId || !userId) {
    return res.status(400).json({ error: 'institutionId and userId are required.' });
  }

  try {
    const { user } = getAuthorizedMembership(userId, institutionId);
    const lessons = getLessonsForUser(user.id, institution.id);
    const nextLesson = getNextLesson(user.id, institution.id);
    const conflicts = detectConflicts(institution.id);

    res.json({ user, institution, lessons, nextLesson, conflicts });
  } catch (error) {
    res.status(403).json({ error: error.message });
  }
});

app.get('/api/notifications', (req, res) => {
  const { institutionId, userId } = req.query;
  if (!institutionId || !userId) {
    return res.status(400).json({ error: 'institutionId and userId are required.' });
  }

  try {
    const { user } = getAuthorizedMembership(userId, institutionId);
    const reminders = generateUpcomingRemindersForUser(user.id, institution.id);
    const notifications = listNotificationsForUser(user.id, institution.id);
    res.json({ user, institution: { id: institutionId }, reminders, notifications });
  } catch (error) {
    res.status(403).json({ error: error.message });
  }
});

app.patch('/api/preferences', (req, res) => {
  const { institutionId, userId, preferences } = req.body || {};
  if (!institutionId || !userId) {
    return res.status(400).json({ error: 'institutionId and userId are required.' });
  }

  try {
    const { user } = getAuthorizedMembership(userId, institutionId);
    const updated = updateUserPreferences(user.id, preferences || {});
    res.json({ user: updated, status: 'updated' });
  } catch (error) {
    res.status(403).json({ error: error.message });
  }
});

app.post('/api/chat', (req, res) => {
  const { institutionId, userId, prompt } = req.body || {};
  if (!institutionId || !userId || !prompt) {
    return res.status(400).json({ error: 'institutionId, userId, and prompt are required.' });
  }

  try {
    const { user, institution } = getAuthorizedMembership(userId, institutionId);
    const answer = answerSchoolQuestion({ user, institution, query: prompt, db });

    db.prepare(`
      INSERT INTO conversations (id, institution_id, user_id, prompt, response)
      VALUES (?, ?, ?, ?, ?)
    `).run(`conv-${Date.now()}`, institution.id, user.id, prompt, answer.answer);

    res.json({ answer: answer.answer, confidence: answer.confidence, institution: institution.name, user: user.name });
  } catch (error) {
    res.status(403).json({ error: error.message });
  }
});

app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.listen(port, () => {
  console.log(`Lext is running on http://localhost:${port}`);
});
