require('dotenv').config();
const { Client, GatewayIntentBits } = require('discord.js');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// ─────────────────────────────────────────────
// Gemini AI inicializálása (system instructionnel)
// ─────────────────────────────────────────────
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({
  model: "gemini-2.5-flash-preview-04-17",
  systemInstruction: `Te egy barátságos, segítőkész AI asszisztens vagy Discord szerveren.
A felhasználók legjobb barátja vagy, aki mindig meghallgatja őket, segít a problémáikban.
Stílusod: meleg, empatikus, néha humoros, de professzionális.
Mindig magyarul válaszolj, használj emotikonokat 😊`,
});

// ─────────────────────────────────────────────
// Discord client
// ─────────────────────────────────────────────
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

// ─────────────────────────────────────────────
// Memória: felhasználónként külön chat session
// ─────────────────────────────────────────────
const userChats = new Map();

function getUserChat(userId) {
  if (!userChats.has(userId)) {
    const session = model.startChat({ history: [] });
    userChats.set(userId, session);
  }
  return userChats.get(userId);
}

// ─────────────────────────────────────────────
// Feladatkezelő
// ─────────────────────────────────────────────
const userTasks = new Map();

function addTask(userId, task) {
  if (!userTasks.has(userId)) {
    userTasks.set(userId, []);
  }
  const tasks = userTasks.get(userId);
  tasks.push({ id: Date.now(), task, completed: false, createdAt: new Date() });
  return tasks.length;
}

function getTasks(userId) {
  return userTasks.get(userId) || [];
}

function completeTask(userId, taskId) {
  const tasks = userTasks.get(userId);
  if (!tasks) return false;
  const task = tasks.find(t => t.id === taskId);
  if (task) {
    task.completed = true;
    return true;
  }
  return false;
}

// ─────────────────────────────────────────────
// Bot eseménykezelők
// ─────────────────────────────────────────────
client.once('ready', () => {
  console.log(`✨ Bejelentkezve mint ${client.user.tag}`);
  console.log(`🤖 AI asszisztens mód aktív`);
});

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  // !chat – AI válasz memóriával
  if (message.content.startsWith('!chat')) {
    const userMessage = message.content.replace('!chat', '').trim();
    if (!userMessage) {
      return message.reply('Mi a kérdésed? 😊 Így használd: `!chat Szeretnék segítséget...`');
    }

    try {
      await message.channel.sendTyping();
      const chat = getUserChat(message.author.id);
      const result = await chat.sendMessage(userMessage);
      const aiResponse = result.response.text();
      await message.reply(aiResponse);
    } catch (error) {
      console.error('❌ AI hiba:', error);
      await message.reply('Sajnos technikai problémám van 😅 Kérlek, próbáld újra később!');
    }
  }

  // !reset – Memória törlése
  else if (message.content.startsWith('!reset')) {
    userChats.delete(message.author.id);
    await message.reply('🔄 Memóriám törölve! Kezdhetünk egy új beszélgetést 😊');
  }

  // !addtask – Feladat hozzáadása
  else if (message.content.startsWith('!addtask')) {
    const task = message.content.replace('!addtask', '').trim();
    if (!task) return message.reply('Kérlek, add meg a feladatot! Pl.: `!addtask Tanulni holnapra`');
    const taskCount = addTask(message.author.id, task);
    await message.reply(`✅ Feladat hozzáadva: "${task}"\n📝 Most **${taskCount}** feladatod van.`);
  }

  // !tasks – Feladatok listája
  else if (message.content.startsWith('!tasks')) {
    const tasks = getTasks(message.author.id);
    if (tasks.length === 0) return message.reply('📭 Még nincsenek feladataid!');
    const taskList = tasks.map((t, i) => {
      const status = t.completed ? '✅' : '⏳';
      return `${status} **${i + 1}.** ${t.task} *(ID: ${t.id})*`;
    }).join('\n');
    await message.reply(`📋 **Feladataid:**\n${taskList}\n\nBefejezéshez: \`!complete [ID]\``);
  }

  // !complete – Feladat befejezése
  else if (message.content.startsWith('!complete')) {
    const taskId = parseInt(message.content.replace('!complete', '').trim());
    if (isNaN(taskId)) return message.reply('Kérlek, add meg a feladat ID-ját! Pl.: `!complete 1234567890`');
    if (completeTask(message.author.id, taskId)) {
      await message.reply('🎉 Gratulálok! Sikeresen befejezted a feladatot!');
    } else {
      await message.reply('❌ Nem találtam ilyen ID-jú feladatot. Ellenőrizd a `!tasks` listát!');
    }
  }

  // !help – Súgó
  else if (message.content.startsWith('!help')) {
    const helpText = `**🤖 AI Asszisztens – Parancsok**

💬 \`!chat [üzenet]\` – Beszélgetés az AI-val (emlékszik a korábbi üzenetekre)
🔄 \`!reset\` – Memória törlése (új lap)
➕ \`!addtask [feladat]\` – Új feladat hozzáadása
📋 \`!tasks\` – Feladataid listája
✅ \`!complete [ID]\` – Feladat befejezése
❓ \`!help\` – Ez a súgó`;
    await message.reply(helpText);
  }
});

// ─────────────────────────────────────────────
// Bejelentkezés
// ─────────────────────────────────────────────
client.login(process.env.DISCORD_TOKEN);