const mongoose = require('mongoose');

// ── Schema ─────────────────────────────────────────────────────────────────
const streakSchema = new mongoose.Schema({
  userId:        { type: String, required: true },
  guildId:       { type: String, required: true },
  baseUsername:  { type: String, default: '' },
  streakCount:   { type: Number, default: 0 },
  lastActivity:  { type: Number, default: 0 },
  lastStreakDay: { type: String, default: '' },
  streakEnabled: { type: Boolean, default: true },
  reminderSent:  { type: Boolean, default: false },
}, { timestamps: true });

streakSchema.index({ userId: 1, guildId: 1 }, { unique: true });

const Streak = mongoose.model('Streak', streakSchema);

// ── Connect ────────────────────────────────────────────────────────────────
async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('❌ MONGODB_URI is not set in .env');
    process.exit(1);
  }
  await mongoose.connect(uri);
  console.log('✅ Connected to MongoDB');
}

// ── Operations ─────────────────────────────────────────────────────────────

async function getUser(userId, guildId) {
  return Streak.findOne({ userId, guildId }).lean();
}

async function upsertUser(data) {
  const { userId, guildId, ...rest } = data;
  await Streak.findOneAndUpdate(
    { userId, guildId },
    { $set: rest },
    { upsert: true, new: true }
  );
}

async function getAllActiveUsers() {
  return Streak.find({ streakEnabled: true, streakCount: { $gt: 0 } }).lean();
}

async function setStreakEnabled(userId, guildId, enabled) {
  await Streak.updateOne({ userId, guildId }, { $set: { streakEnabled: enabled } });
}

async function setReminderSent(userId, guildId, sent) {
  await Streak.updateOne({ userId, guildId }, { $set: { reminderSent: sent } });
}

async function resetStreak(userId, guildId) {
  await Streak.updateOne({ userId, guildId }, {
    $set: { streakCount: 0, lastActivity: 0, lastStreakDay: '', reminderSent: false }
  });
}

module.exports = { connectDB, getUser, upsertUser, getAllActiveUsers, setStreakEnabled, setReminderSent, resetStreak };
