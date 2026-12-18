const { db } = require('../db');

function listUsersForInstitution(institutionId) {
  return db.prepare('SELECT * FROM users WHERE institution_id = ? ORDER BY name ASC').all(institutionId);
}

function getDefaultUserForInstitution(institutionId) {
  const users = listUsersForInstitution(institutionId);
  return users[0] || null;
}

function updateUserPreferences(userId, preferences) {
  const current = db.prepare('SELECT preferences FROM users WHERE id = ?').get(userId);
  const existing = current && current.preferences ? JSON.parse(current.preferences) : {};
  const merged = { ...existing, ...preferences };

  db.prepare('UPDATE users SET preferences = ? WHERE id = ?').run(JSON.stringify(merged), userId);
  return getUserById(userId);
}

function getUserById(userId) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId) || null;
}

module.exports = {
  listUsersForInstitution,
  getDefaultUserForInstitution,
  updateUserPreferences,
  getUserById,
};
