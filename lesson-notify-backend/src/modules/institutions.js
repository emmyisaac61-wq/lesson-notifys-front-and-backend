const { db } = require('../db');
const { getUserById } = require('./auth');

function validateInstitutionConfig(payload = {}) {
  const configType = payload.type || payload.institutionType || payload.config?.type || payload.config?.institutionType;
  const normalized = { ...payload, type: configType };
  const errors = [];
  const warnings = [];
  const missing = [];

  const required = ['name', 'type', 'country', 'timezone', 'language'];
  for (const key of required) {
    if (!payload[key]) {
      missing.push(key);
    }
  }

  if (!['primary', 'secondary', 'university', 'specialized'].includes(normalized.type)) {
    errors.push('Institution type must be one of: primary, secondary, university, or specialized.');
  }

  if (!normalized.name || normalized.name.trim().length < 3) {
    errors.push('Institution name must be at least 3 characters long.');
  }

  const timezonePattern = /\w+\/[A-Za-z_\/\-]+/;
  if (normalized.timezone && !timezonePattern.test(normalized.timezone)) {
    warnings.push('Timezone should use IANA format such as Europe/London or America/Toronto.');
  }

  if (normalized.theme && !['navy-cyan', 'violet-navy', 'emerald', 'sunset'].includes(normalized.theme)) {
    warnings.push('Theme was set to a custom value; verify it matches the supported brand palette.');
  }

  return { valid: errors.length === 0, missing, warnings, errors };
}

function buildInstitutionProposal(payload = {}) {
  const typeValue = payload.type || payload.institutionType || 'secondary';
  const config = {
    institutionType: typeValue,
    name: payload.name || 'New Institution',
    shortName: (payload.name || 'New Institution').split(' ').map((word) => word[0]).join('').slice(0, 6).toUpperCase(),
    country: payload.country || 'Unknown',
    timezone: payload.timezone || 'UTC',
    language: payload.language || 'en',
    theme: payload.theme || 'navy-cyan',
    calendar: {
      academicYear: payload.academicYear || '2026/27',
      weekStartsOn: payload.weekStartsOn || 'Monday',
    },
    reminderPolicy: {
      defaultWindowMinutes: payload.defaultReminderMinutes || 30,
      channels: payload.channels || ['in-app'],
    },
    enabledFeatures: payload.enabledFeatures || ['chat', 'timetable', 'notifications'],
  };

  const validation = validateInstitutionConfig({ ...payload, type: typeValue });
  return { config, validation, status: validation.valid ? 'ready' : 'needs-review' };
}

function saveInstitutionConfig(institutionId, payload) {
  const normalized = payload && payload.type ? payload : { ...payload, type: payload?.institutionType || payload?.type || 'secondary' };
  const validation = validateInstitutionConfig(normalized);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }

  const institution = db.prepare('SELECT * FROM institutions WHERE id = ?').get(institutionId) || null;
  const nextConfig = JSON.stringify(normalized);

  if (institution) {
    db.prepare(`
      UPDATE institutions
      SET name = ?, type = ?, country = ?, timezone = ?, language = ?, theme = ?, config = ?, status = 'approved', updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(normalized.name, normalized.type, normalized.country, normalized.timezone, normalized.language, normalized.theme, nextConfig, institutionId);
    return db.prepare('SELECT * FROM institutions WHERE id = ?').get(institutionId);
  }

  const newId = institutionId || `inst-${Date.now()}`;
  db.prepare(`
    INSERT INTO institutions (id, name, type, country, timezone, language, theme, status, config)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', ?)
  `).run(newId, normalized.name, normalized.type, normalized.country, normalized.timezone, normalized.language, normalized.theme, nextConfig);

  return db.prepare('SELECT * FROM institutions WHERE id = ?').get(newId);
}

function listInstitutions() {
  return db.prepare('SELECT * FROM institutions ORDER BY name ASC').all();
}

module.exports = {
  validateInstitutionConfig,
  buildInstitutionProposal,
  saveInstitutionConfig,
  listInstitutions,
  getUserById,
};
