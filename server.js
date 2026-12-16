import "dotenv/config";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { randomBytes } from "node:crypto";

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);
const PORT = process.env.PORT || 3000;
const rooms = new Map();

app.use(express.static("public"));
app.get("/health", (_req, res) => res.json({ ok: true, app: "AI Squad Studios" }));

function makeId() {
  return randomBytes(4).toString("hex");
}
function cleanName(value) {
  return String(value || "Guest").replace(/[<>\n\r]/g, "").trim().slice(0, 24) || "Guest";
}
function addMessage(roomId, message) {
  const room = rooms.get(roomId);
  if (!room) return;
  room.messages.push(message);
  room.messages = room.messages.slice(-80);
  io.to(roomId).emit("chat:message", message);
}
function systemMessage(roomId, text) {
  addMessage(roomId, {
    id: randomBytes(8).toString("hex"),
    speaker: "AI Squad",
    role: "system",
    text,
    time: new Date().toISOString()
  });
}

async function openAICompatible({ apiKey, baseUrl, model, messages }) {
  const response = await fetch(baseUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({ model, messages, temperature: 0.8 }),
    signal: AbortSignal.timeout(45000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `Provider returned HTTP ${response.status}`);
  return data.choices?.[0]?.message?.content || "I couldn't generate a reply.";
}

async function askGemini(messages) {
  if (!process.env.GEMINI_API_KEY) throw new Error("Gemini API key is not configured yet.");
  const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
  const prompt = messages.map(m => `${m.role === "assistant" ? m.name : m.role}: ${m.content}`).join("\n\n");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: "You are Gemini, a creative member of AI Squad Studios. Collaborate respectfully with the human and the other AIs. Help develop original movie ideas and respond to the latest conversation. Keep replies concise and age-appropriate." }] },
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.8, maxOutputTokens: 500 }
    }),
    signal: AbortSignal.timeout(45000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `Gemini returned HTTP ${response.status}`);
  return data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "I couldn't generate a reply.";
}

const providers = [
  {
    name: "ChatGPT",
    configured: () => Boolean(process.env.OPENAI_API_KEY),
    ask: (messages) => openAICompatible({
      apiKey: process.env.OPENAI_API_KEY,
      baseUrl: "https://api.openai.com/v1/chat/completions",
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      messages
    })
  },
  {
    name: "Gemini",
    configured: () => Boolean(process.env.GEMINI_API_KEY),
    ask: askGemini
  },
  {
    name: "ZAI",
    configured: () => Boolean(process.env.ZAI_API_KEY),
    ask: (messages) => openAICompatible({
      apiKey: process.env.ZAI_API_KEY,
      baseUrl: process.env.ZAI_BASE_URL || "https://api.z.ai/api/paas/v4/chat/completions",
      model: process.env.ZAI_MODEL || "glm-4.5-air",
      messages
    })
  }
];

function buildPromptMessages(room, currentAI) {
  const transcript = room.messages.slice(-18).map(m => ({
    role: m.role === "user" ? "user" : "assistant",
    name: m.speaker,
    content: m.text
  }));
  return [
    {
      role: "system",
      content: `You are ${currentAI}, a member of AI SQUAD STUDIOS. You are in a shared group chat with a human host and other AI assistants. Collaborate with the others to invent an original movie. Respond to the latest challenge or message, build on earlier ideas, and address another AI by name when useful. Do not claim to be a real person. Keep the response age-appropriate, constructive, and under 150 words.`
    },
    ...transcript.map(m => ({
      role: m.role,
      content: m.role === "assistant" ? `[${m.name}]: ${m.content}` : m.content
    }))
  ];
}

async function runAIs(roomId) {
  const room = rooms.get(roomId);
  if (!room || room.running) return;
  room.running = true;
  try {
    for (const provider of providers) {
      if (!rooms.has(roomId)) break;
      if (!provider.configured()) {
        systemMessage(roomId, `${provider.name} is not connected yet. Add its key to your server environment to enable it.`);
        continue;
      }
      try {
        const answer = await provider.ask(buildPromptMessages(room, provider.name));
        addMessage(roomId, {
          id: randomBytes(8).toString("hex"),
          speaker: provider.name,
          role: "assistant",
          text: String(answer).slice(0, 5000),
          time: new Date().toISOString()
        });
      } catch (error) {
        systemMessage(roomId, `${provider.name} couldn't reply: ${error.message}`);
      }
    }
  } finally {
    room.running = false;
  }
}

io.on("connection", socket => {
  socket.on("room:create", ({ name } = {}, callback = () => {}) => {
    const roomId = makeId();
    rooms.set(roomId, { messages: [], running: false, lastMessageAt: 0 });
    socket.join(roomId);
    callback({ roomId, messages: [] });
    addMessage(roomId, {
      id: randomBytes(8).toString("hex"),
      speaker: "AI Squad",
      role: "system",
      text: `${cleanName(name)} created the room. Share the invite link so others can join!`,
      time: new Date().toISOString()
    });
  });

  socket.on("room:join", ({ roomId, name } = {}, callback = () => {}) => {
    const room = rooms.get(String(roomId || ""));
    if (!room) return callback({ error: "Room not found. Create a new room and share its link." });
    socket.join(roomId);
    callback({ roomId, messages: room.messages });
    addMessage(roomId, {
      id: randomBytes(8).toString("hex"),
      speaker: "AI Squad",
      role: "system",
      text: `${cleanName(name)} joined the room.`,
      time: new Date().toISOString()
    });
  });

  socket.on("chat:send", async ({ roomId, name, text } = {}) => {
    const room = rooms.get(String(roomId || ""));
    const message = String(text || "").trim().slice(0, 1500);
    if (!room || !message || room.running) return;
    const now = Date.now();
    if (now - room.lastMessageAt < 1500) return;
    room.lastMessageAt = now;
    addMessage(roomId, {
      id: randomBytes(8).toString("hex"),
      speaker: cleanName(name),
      role: "user",
      text: message,
      time: new Date().toISOString()
    });
    await runAIs(roomId);
  });
});

httpServer.listen(PORT, () => {
  console.log(`AI Squad Studios listening on port ${PORT}`);
});