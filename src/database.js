const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'streak.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS streaks (
    userId      TEXT NOT NULL,
    guildId     TEXT NOT NULL,
    baseUsername TEXT DEFAULT '',
    streakCount  INTEGER DEFAULT 0,
    lastActivity INTEGER DEFAULT 0,
    lastStreakDay TEXT DEFAULT '',
    streakEnabled INTEGER DEFAULT 1,
    reminderSent  INTEGER DEFAULT 0,
    PRIMARY KEY (userId, guildId)
  )
`);

const stmts = {
  get:    db.prepare('SELECT * FROM streaks WHERE userId = ? AND guildId = ?'),
  insert: db.prepare(`
    INSERT INTO streaks (userId, guildId, baseUsername, streakCount, lastActivity, lastStreakDay, streakEnabled, reminderSent)
    VALUES (@userId, @guildId, @baseUsername, @streakCount, @lastActivity, @lastStreakDay, @streakEnabled, @reminderSent)
  `),
  update: db.prepare(`
    UPDATE streaks SET
      baseUsername  = @baseUsername,
      streakCount   = @streakCount,
      lastActivity  = @lastActivity,
      lastStreakDay = @lastStreakDay,
      streakEnabled = @streakEnabled,
      reminderSent  = @reminderSent
    WHERE userId = @userId AND guildId = @guildId
  `),
  allActive: db.prepare('SELECT * FROM streaks WHERE streakEnabled = 1 AND streakCount > 0'),
  setEnabled: db.prepare('UPDATE streaks SET streakEnabled = @enabled WHERE userId = @userId AND guildId = @guildId'),
  setReminder: db.prepare('UPDATE streaks SET reminderSent = @sent WHERE userId = @userId AND guildId = @guildId'),
  resetStreak: db.prepare('UPDATE streaks SET streakCount = 0, lastActivity = 0, lastStreakDay = \'\', reminderSent = 0 WHERE userId = @userId AND guildId = @guildId'),
};

function getUser(userId, guildId) {
  return stmts.get.get(userId, guildId);
}

function upsertUser(data) {
  const existing = stmts.get.get(data.userId, data.guildId);
  if (existing) {
    stmts.update.run({ ...existing, ...data });
  } else {
    stmts.insert.run({
      userId: data.userId,
      guildId: data.guildId,
      baseUsername: data.baseUsername || '',
      streakCount: data.streakCount || 0,
      lastActivity: data.lastActivity || 0,
      lastStreakDay: data.lastStreakDay || '',
      streakEnabled: data.streakEnabled !== undefined ? data.streakEnabled : 1,
      reminderSent: data.reminderSent || 0,
      ...data,
    });
  }
}

function getAllActiveUsers() {
  return stmts.allActive.all();
}

function setStreakEnabled(userId, guildId, enabled) {
  stmts.setEnabled.run({ userId, guildId, enabled: enabled ? 1 : 0 });
}

function setReminderSent(userId, guildId, sent) {
  stmts.setReminder.run({ userId, guildId, sent: sent ? 1 : 0 });
}

function resetStreak(userId, guildId) {
  stmts.resetStreak.run({ userId, guildId });
}

module.exports = { getUser, upsertUser, getAllActiveUsers, setStreakEnabled, setReminderSent, resetStreak };
