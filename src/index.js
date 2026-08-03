require('dotenv').config();
const { Client, GatewayIntentBits, Partials } = require('discord.js');
const { connectDB } = require('./database');
const { handleMessage, handleDMMessage } = require('./streakManager');
const { startScheduler } = require('./scheduler');
const { ensureMilestoneRoles } = require('./roleManager');

if (!process.env.DISCORD_TOKEN) {
  console.error('❌ DISCORD_TOKEN is not set in .env');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.DirectMessages,
  ],
  partials: [Partials.Channel, Partials.Message],
});

async function main() {
  // Connect to MongoDB first
  await connectDB();

  client.once('ready', async () => {
    console.log(`✅ Logged in as ${client.user.tag}`);
    console.log(`📡 Watching ${client.guilds.cache.size} guild(s)`);

    // Ensure milestone roles exist in all guilds
    for (const guild of client.guilds.cache.values()) {
      try {
        await ensureMilestoneRoles(guild);
        console.log(`✅ Roles ready in: ${guild.name}`);
      } catch (err) {
        console.error(`Failed to setup roles in ${guild.name}:`, err.message);
      }
    }

    // Start the reminder/expiry scheduler
    startScheduler(client);
  });

  client.on('guildCreate', async (guild) => {
    console.log(`Joined new guild: ${guild.name}`);
    try {
      await ensureMilestoneRoles(guild);
    } catch (err) {
      console.error(`Failed to setup roles in new guild ${guild.name}:`, err.message);
    }
  });

  client.on('messageCreate', async (message) => {
    try {
      // DM channel — handle enable/disable commands only
      if (!message.guild) {
        await handleDMMessage(message, client);
        return;
      }
      // Server channel — full streak handling
      await handleMessage(message);
    } catch (err) {
      console.error('Error handling message:', err);
    }
  });

  client.on('error', (err) => {
    console.error('Discord client error:', err);
  });

  process.on('unhandledRejection', (err) => {
    console.error('Unhandled promise rejection:', err);
  });

  await client.login(process.env.DISCORD_TOKEN);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
