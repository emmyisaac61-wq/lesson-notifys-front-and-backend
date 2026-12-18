const fs = require('fs');
const path = require('path');
const { dbPath } = require('./config');

const filePath = path.resolve(process.cwd(), dbPath);
const directory = path.dirname(filePath);
fs.mkdirSync(directory, { recursive: true });

const defaultState = {
  institutions: [],
  users: [],
  lessons: [],
  notifications: [],
  conversations: [],
  audit_events: [],
};

function loadState() {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return JSON.parse(JSON.stringify(defaultState));
    const parsed = JSON.parse(raw);
    return {
      ...JSON.parse(JSON.stringify(defaultState)),
      ...parsed,
    };
  } catch {
    return JSON.parse(JSON.stringify(defaultState));
  }
}

let state = loadState();

function saveState() {
  fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
}

function getTable(name) {
  if (!state[name]) state[name] = [];
  return state[name];
}

function matchCondition(row, field, operator, value) {
  const actual = row[field];
  switch (operator) {
    case '=':
      return actual == value;
    case '>=':
      return new Date(actual).getTime() >= new Date(value).getTime();
    case '<=':
      return new Date(actual).getTime() <= new Date(value).getTime();
    default:
      return actual == value;
  }
}

function parseConditions(whereClause, values) {
  if (!whereClause) return () => true;
  const segments = whereClause.split(/\s+AND\s+/i);
  const conditions = segments.map((segment) => {
    const match = segment.match(/^([A-Za-z_0-9]+)\s*(>=|<=|=)\s*\?$/i);
    if (!match) return null;
    const [, field, operator] = match;
    const value = values.shift();
    return { field, operator, value };
  }).filter(Boolean);

  return (row) => conditions.every(({ field, operator, value }) => matchCondition(row, field, operator, value));
}

function parseInsert(tableName, sql) {
  const match = sql.match(/INSERT\s+(?:OR\s+IGNORE\s+)?INTO\s+([A-Za-z_0-9_]+)\s*\(([^)]*)\)\s*VALUES\s*\((.*)\)/is);
  if (!match) return null;
  const [, table, columnsText, valuesText] = match;
  const columns = columnsText.split(',').map((col) => col.trim().replace(/`/g, ''));
  if (valuesText.includes('@')) {
    const objectValues = {};
    valuesText.replace(/@([A-Za-z_0-9_]+)/g, (_, name) => {
      objectValues[name] = null;
      return '';
    });
    return { table: tableName || table, columns, values: objectValues };
  }
  return { table: tableName || table, columns, values: valuesText };
}

function splitInsertValues(valuesText) {
  const tokens = [];
  let current = '';
  let quoteChar = null;
  let escaped = false;

  for (let i = 0; i < valuesText.length; i += 1) {
    const char = valuesText[i];

    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }

    if (char === '\\') {
      current += char;
      escaped = true;
      continue;
    }

    if ((char === "'" || char === '"') && quoteChar === char) {
      current += char;
      quoteChar = null;
      continue;
    }

    if ((char === "'" || char === '"') && !quoteChar) {
      quoteChar = char;
      current += char;
      continue;
    }

    if (char === ',' && !quoteChar) {
      tokens.push(current.trim());
      current = '';
      continue;
    }

    current += char;
  }

  if (current.trim()) tokens.push(current.trim());
  return tokens.filter((token) => token.length > 0);
}

function resolveInsertValue(token) {
  const trimmed = token.trim();
  if (trimmed === 'NULL' || trimmed === 'null') return null;
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/""/g, '"');
  }
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (trimmed === 'TRUE' || trimmed === 'true') return true;
  if (trimmed === 'FALSE' || trimmed === 'false') return false;
  return trimmed;
}

function normalizeRow(row, keys) {
  return keys.reduce((acc, key) => {
    if (row && Object.prototype.hasOwnProperty.call(row, key)) acc[key] = row[key];
    return acc;
  }, {});
}

function prepare(sql) {
  const upper = sql.trim().toUpperCase();
  return {
    get: (...args) => {
      const rows = this.all ? this.all(...args) : query(sql, args);
      return rows[0] || undefined;
    },
    all: (...args) => query(sql, args),
    run: (...args) => {
      const result = execute(sql, args);
      return { changes: result.changes || 0, lastInsertRowid: result.lastInsertRowid || null };
    },
  };
}

function query(sql, args) {
  const trimmed = sql.trim();
  const selectMatch = trimmed.match(/^SELECT\s+\*\s+FROM\s+([A-Za-z_0-9_]+)(?:\s+WHERE\s+(.+?))?(?:\s+ORDER\s+BY\s+([A-Za-z_0-9_]+)\s+(ASC|DESC))?\s*$/is);

  if (selectMatch) {
    const [, tableName, whereClause, orderField, orderDirection] = selectMatch;
    const table = getTable(tableName);
    const values = [...args];
    const filter = parseConditions(whereClause, values);
    const rows = table.filter((row) => filter(row));
    if (orderField) {
      rows.sort((a, b) => {
        const left = a[orderField] || '';
        const right = b[orderField] || '';
        if (typeof left === 'string' && typeof right === 'string') {
          return orderDirection === 'DESC' ? right.localeCompare(left) : left.localeCompare(right);
        }
        return orderDirection === 'DESC' ? Number(right) - Number(left) : Number(left) - Number(right);
      });
    }
    return rows.map((row) => ({ ...row }));
  }

  if (/^SELECT\s+\*\s+FROM\s+[A-Za-z_0-9_]+\s*$/i.test(trimmed)) {
    const tableName = trimmed.match(/^SELECT\s+\*\s+FROM\s+([A-Za-z_0-9_]+)/i)[1];
    return getTable(tableName).map((row) => ({ ...row }));
  }

  throw new Error(`Unsupported query: ${trimmed}`);
}

function execute(sql, args) {
  const trimmed = sql.trim();

  if (/^CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+/i.test(trimmed)) {
    const tableMatch = trimmed.match(/^CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([A-Za-z_0-9_]+)/i);
    if (tableMatch) {
      const tableName = tableMatch[1];
      getTable(tableName);
      saveState();
      return { changes: 0 };
    }
  }

  if (/^INSERT\s+(?:OR\s+IGNORE\s+)?INTO/i.test(trimmed)) {
    const match = trimmed.match(/^INSERT\s+(?:OR\s+IGNORE\s+)?INTO\s+([A-Za-z_0-9_]+)\s*\(([^)]*)\)\s*VALUES\s*\((.*)\)$/is);
    if (!match) {
      const objectMatch = trimmed.match(/^INSERT\s+(?:OR\s+IGNORE\s+)?INTO\s+([A-Za-z_0-9_]+)\s*\(([^)]*)\)\s*VALUES\s*\((.*)\)\s*$/is);
      if (!objectMatch) throw new Error(`Unsupported insert: ${trimmed}`);
    }
    const [, tableName, columnsText, valuesText] = match;
    const columns = columnsText.split(',').map((column) => column.trim().replace(/`/g, ''));
    const table = getTable(tableName);
    const payload = {};
    const tokens = splitInsertValues(valuesText);
    const resolvedValues = [];
    let argIndex = 0;

    tokens.forEach((token) => {
      if (token === '?') {
        resolvedValues.push(args[argIndex]);
        argIndex += 1;
        return;
      }

      resolvedValues.push(resolveInsertValue(token));
    });

    columns.forEach((column, index) => {
      payload[column] = resolvedValues[index];
    });

    const existingKey = columns.includes('id') ? payload.id : null;
    if (existingKey && table.some((row) => row.id === existingKey)) {
      return { changes: 0 };
    }

    table.push(payload);
    saveState();
    return { changes: 1, lastInsertRowid: payload.id || null };
  }

  if (/^UPDATE\s+[A-Za-z_0-9_]+\s+SET/i.test(trimmed)) {
    const updateMatch = trimmed.match(/^UPDATE\s+([A-Za-z_0-9_]+)\s+SET\s+(.+?)\s+WHERE\s+(.+)$/is);
    if (!updateMatch) throw new Error(`Unsupported update: ${trimmed}`);
    const [, tableName, setClause, whereClause] = updateMatch;
    const table = getTable(tableName);
    const whereParts = whereClause.split(/\s*=/);
    const fieldName = whereParts[0].trim();
    const expectedValue = args[args.length - 1];
    const rowIndex = table.findIndex((row) => row[fieldName] == expectedValue);
    if (rowIndex === -1) return { changes: 0 };

    const assignments = setClause.split(',').map((part) => part.trim());
    assignments.forEach((assignment) => {
      const match = assignment.match(/^([A-Za-z_0-9_]+)\s*=\s*\?$/i);
      if (!match) return;
      const [, columnName] = match;
      const value = args[assignments.indexOf(assignment)];
      table[rowIndex][columnName] = value;
    });

    saveState();
    return { changes: 1 };
  }

  if (/^DELETE\s+FROM\s+/i.test(trimmed)) {
    const tableMatch = trimmed.match(/^DELETE\s+FROM\s+([A-Za-z_0-9_]+)/i);
    if (!tableMatch) throw new Error(`Unsupported delete: ${trimmed}`);
    const tableName = tableMatch[1];
    const table = getTable(tableName);
    if (!args[0]) return { changes: 0 };
    const index = table.findIndex((row) => row.id === args[0]);
    if (index >= 0) table.splice(index, 1);
    saveState();
    return { changes: index >= 0 ? 1 : 0 };
  }

  throw new Error(`Unsupported SQL: ${trimmed}`);
}

function createSchema() {
  ['institutions', 'users', 'lessons', 'notifications', 'conversations', 'audit_events'].forEach((tableName) => getTable(tableName));
  saveState();
}

function shouldSeedDatabase() {
  const lessons = getTable('lessons');
  if (!lessons.length) return true;
  const now = Date.now();
  return lessons.every((lesson) => new Date(lesson.starts_at).getTime() < now);
}

function buildWeeklyLessonDate(dayIndex, hour, minute, offsetDays = 0) {
  const base = new Date();
  const monday = new Date(base);
  const day = monday.getDay();
  const difference = day === 0 ? -6 : 1 - day;
  monday.setDate(base.getDate() + difference + offsetDays);
  monday.setHours(0, 0, 0, 0);

  const lessonDate = new Date(monday);
  lessonDate.setDate(monday.getDate() + dayIndex);
  lessonDate.setHours(hour, minute, 0, 0);

  if (lessonDate.getTime() < Date.now()) {
    lessonDate.setDate(lessonDate.getDate() + 7);
  }

  return lessonDate;
}

function seedDatabase() {
  Object.keys(defaultState).forEach((tableName) => {
    state[tableName] = [];
  });

  const institutionRows = [
    {
      id: 'northfield-academy',
      name: 'Northfield Academy',
      type: 'secondary',
      country: 'United Kingdom',
      timezone: 'Europe/London',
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
    },
    {
      id: 'city-tech-university',
      name: 'City Tech University',
      type: 'university',
      country: 'Canada',
      timezone: 'America/Toronto',
      language: 'en',
      theme: 'violet-navy',
      status: 'approved',
      config: JSON.stringify({
        institutionType: 'university',
        academicYear: '2026/27',
        semesters: 2,
        reminderPolicy: { defaultWindowMinutes: 45, channels: ['in-app', 'email'] },
        calendar: { weekStartsOn: 'Monday' },
      }),
    },
  ];

  const userRows = [
    {
      id: 'northfield-admin',
      institution_id: 'northfield-academy',
      name: 'Naomi Clarke',
      role: 'Super Administrator',
      email: 'naomi@northfield.example',
      permissions: JSON.stringify({ manageInstitution: true, viewAllTimetables: true }),
      preferences: JSON.stringify({ language: 'en', reminders: true }),
    },
    {
      id: 'northfield-teacher',
      institution_id: 'northfield-academy',
      name: 'Daniel Reed',
      role: 'Teacher',
      email: 'daniel@northfield.example',
      permissions: JSON.stringify({ viewSchedule: true, broadcastAnnouncements: true }),
      preferences: JSON.stringify({ language: 'en', reminderWindowMinutes: 35 }),
    },
    {
      id: 'northfield-student',
      institution_id: 'northfield-academy',
      name: 'Aisha Khan',
      role: 'Student',
      email: 'aisha@northfield.example',
      permissions: JSON.stringify({ viewOwnSchedule: true, viewOwnNotifications: true }),
      preferences: JSON.stringify({ language: 'en', reminderWindowMinutes: 30 }),
    },
    {
      id: 'city-admin',
      institution_id: 'city-tech-university',
      name: 'Priya Menon',
      role: 'Institution Administrator',
      email: 'priya@citytech.example',
      permissions: JSON.stringify({ manageInstitution: true, manageFaculty: true }),
      preferences: JSON.stringify({ language: 'en', notifications: true }),
    },
    {
      id: 'city-teacher',
      institution_id: 'city-tech-university',
      name: 'Prof. Saeed Nader',
      role: 'Teacher',
      email: 'saeed@citytech.example',
      permissions: JSON.stringify({ viewSchedule: true, manageCourseMaterial: true }),
      preferences: JSON.stringify({ language: 'en', reminderWindowMinutes: 45 }),
    },
    {
      id: 'city-student',
      institution_id: 'city-tech-university',
      name: 'Miguel Santos',
      role: 'Student',
      email: 'miguel@citytech.example',
      permissions: JSON.stringify({ viewOwnSchedule: true, viewAssignments: true }),
      preferences: JSON.stringify({ language: 'en', reminderWindowMinutes: 45 }),
    },
  ];

  const lessonRows = [
    {
      id: 'n-a-math',
      institution_id: 'northfield-academy',
      user_id: 'northfield-student',
      subject: 'Mathematics',
      teacher: 'Mr. Reed',
      class_name: 'Year 10A',
      room: 'B12',
      starts_at: buildWeeklyLessonDate(0, 9, 0).toISOString(),
      ends_at: buildWeeklyLessonDate(0, 9, 55).toISOString(),
      notes: 'Topic: Algebra review',
    },
    {
      id: 'n-a-english',
      institution_id: 'northfield-academy',
      user_id: 'northfield-student',
      subject: 'English',
      teacher: 'Mrs. Collins',
      class_name: 'Year 10A',
      room: 'C4',
      starts_at: buildWeeklyLessonDate(1, 11, 0).toISOString(),
      ends_at: buildWeeklyLessonDate(1, 11, 55).toISOString(),
      notes: 'Essay workshop',
    },
    {
      id: 'n-a-science',
      institution_id: 'northfield-academy',
      user_id: 'northfield-student',
      subject: 'Science',
      teacher: 'Dr. Patel',
      class_name: 'Year 10A',
      room: 'Lab 2',
      starts_at: buildWeeklyLessonDate(2, 14, 0).toISOString(),
      ends_at: buildWeeklyLessonDate(2, 14, 55).toISOString(),
      notes: 'Practical investigation',
    },
    {
      id: 'n-a-ict',
      institution_id: 'northfield-academy',
      user_id: 'northfield-student',
      subject: 'ICT',
      teacher: 'Mr. Reed',
      class_name: 'Year 10A',
      room: 'IT Suite',
      starts_at: buildWeeklyLessonDate(3, 10, 0).toISOString(),
      ends_at: buildWeeklyLessonDate(3, 10, 55).toISOString(),
      notes: 'Data project',
    },
    {
      id: 'u-lecture-1',
      institution_id: 'city-tech-university',
      user_id: 'city-student',
      subject: 'Artificial Intelligence',
      teacher: 'Prof. Nader',
      class_name: 'CS-305',
      room: 'R-210',
      starts_at: buildWeeklyLessonDate(0, 10, 30).toISOString(),
      ends_at: buildWeeklyLessonDate(0, 11, 45).toISOString(),
      notes: 'Machine learning overview',
    },
    {
      id: 'u-lecture-2',
      institution_id: 'city-tech-university',
      user_id: 'city-student',
      subject: 'Systems Design',
      teacher: 'Prof. Nader',
      class_name: 'SE-220',
      room: 'A-204',
      starts_at: buildWeeklyLessonDate(1, 13, 30).toISOString(),
      ends_at: buildWeeklyLessonDate(1, 14, 45).toISOString(),
      notes: 'Requirements gathering',
    },
    {
      id: 'u-lab-1',
      institution_id: 'city-tech-university',
      user_id: 'city-student',
      subject: 'Distributed Systems Lab',
      teacher: 'Mr. Gupta',
      class_name: 'CS-420',
      room: 'Lab 3',
      starts_at: buildWeeklyLessonDate(2, 15, 0).toISOString(),
      ends_at: buildWeeklyLessonDate(2, 16, 15).toISOString(),
      notes: 'Microservice deployment',
    },
  ];

  const notificationRows = [
    {
      id: 'notify-1',
      institution_id: 'northfield-academy',
      user_id: 'northfield-student',
      type: 'upcoming_lesson',
      channel: 'in-app',
      status: 'pending',
      scheduled_for: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      message: 'Your Mathematics lesson starts in 30 minutes in room B12.',
      dedupe_key: 'northfield-student|northfield-academy|upcoming_lesson|n-a-math',
    },
    {
      id: 'notify-2',
      institution_id: 'city-tech-university',
      user_id: 'city-student',
      type: 'upcoming_lesson',
      channel: 'in-app',
      status: 'pending',
      scheduled_for: new Date(Date.now() + 45 * 60 * 1000).toISOString(),
      message: 'Your AI lecture begins in 45 minutes in room R-210.',
      dedupe_key: 'city-student|city-tech-university|upcoming_lesson|u-lecture-1',
    },
  ];

  const tables = { institutions: institutionRows, users: userRows, lessons: lessonRows, notifications: notificationRows };
  Object.entries(tables).forEach(([tableName, rows]) => {
    const existing = getTable(tableName);
    rows.forEach((row) => {
      if (!existing.some((entry) => entry.id === row.id)) existing.push({ ...row });
    });
  });
  saveState();
}

const db = {
  prepare: (sql) => prepare(sql),
  exec: (sql) => { execute(sql, []); },
  pragma: () => undefined,
};

createSchema();
if (shouldSeedDatabase()) seedDatabase();

module.exports = { db, createSchema, seedDatabase, buildWeeklyLessonDate, state };
