const { db } = require('../db');

function getUserById(userId) {
  if (!userId) return null;
  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId) || null;
}

function getInstitutionById(institutionId) {
  if (!institutionId) return null;
  return db.prepare('SELECT * FROM institutions WHERE id = ?').get(institutionId) || null;
}

function getAuthorizedMembership(userId, institutionId) {
  if (!userId || !institutionId) {
    throw new Error('A user and institution are required.');
  }

  const user = getUserById(userId);
  const institution = getInstitutionById(institutionId);

  if (!user || !institution) {
    throw new Error('User or institution was not found.');
  }

  if (user.institution_id !== institutionId) {
    throw new Error('This user is not authorized to access the selected institution.');
  }

  return { user, institution };
}

function authorizeRole(user, roles) {
  const allowed = Array.isArray(roles) ? roles : [roles];
  if (!user || !allowed.includes(user.role)) {
    throw new Error(`This action requires one of these roles: ${allowed.join(', ')}`);
  }
}

module.exports = {
  getUserById,
  getInstitutionById,
  getAuthorizedMembership,
  authorizeRole,
};
