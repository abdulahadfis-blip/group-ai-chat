const socket = io();
const welcome = document.querySelector("#welcome");
const chat = document.querySelector("#chat");
const messagesEl = document.querySelector("#messages");
const nameInput = document.querySelector("#displayName");
const welcomeError = document.querySelector("#welcomeError");
let roomId = null;
let displayName = "Guest";

function showChat(id, history = []) {
  roomId = id;
  welcome.classList.add("hidden");
  chat.classList.remove("hidden");
  history.forEach(renderMessage);
  document.querySelector(".room-title").textContent = "Room " + id;
  history.length ? null : (messagesEl.innerHTML = '<div class="empty">Your room is ready. Send the first challenge to your AI squad!</div>');
  history.length && messagesEl.querySelector(".empty")?.remove();
  history.length && (messagesEl.scrollTop = messagesEl.scrollHeight);
}
function renderMessage(message) {
  messagesEl.querySelector(".empty")?.remove();
  const item = document.createElement("article");
  item.className = "message " + (message.role === "system" ? "system" : message.role === "user" ? "user" : "assistant");
  if (message.role !== "system") {
    const head = document.createElement("div");
    head.className = "message-head";
    head.textContent = message.speaker;
    item.append(head);
  }
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = message.text;
  item.append(bubble);
  messagesEl.append(item);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}
function getRoomFromInput(value) {
  const trimmed = value.trim();
  const match = trimmed.match(/(?:\?|&)room=([a-f0-9]+)/i) || trimmed.match(/\/room\/([a-f0-9]+)/i);
  return match ? match[1] : trimmed;
}
function joinRoom(id) {
  socket.emit("room:join", { roomId: id, name: displayName }, result => {
    if (result?.error) { welcomeError.textContent = result.error; return; }
    history.replaceState({}, "", "?room=" + encodeURIComponent(id));
    showChat(id, result.messages || []);
  });
}
document.querySelector("#joinForm").addEventListener("submit", event => {
  event.preventDefault();
  displayName = nameInput.value.trim() || "Guest";
  socket.emit("room:create", { name: displayName }, result => {
    history.replaceState({}, "", "?room=" + encodeURIComponent(result.roomId));
    showChat(result.roomId, result.messages || []);
  });
});
document.querySelector("#inviteForm").addEventListener("submit", event => {
  event.preventDefault();
  displayName = nameInput.value.trim() || "Guest";
  const id = getRoomFromInput(document.querySelector("#roomCode").value);
  if (!id) { welcomeError.textContent = "Paste a room code or invite link first."; return; }
  joinRoom(id);
});
document.querySelector("#copyInvite").addEventListener("click", async () => {
  const url = location.origin + "/?room=" + encodeURIComponent(roomId);
  try {
    await navigator.clipboard.writeText(url);
    document.querySelector("#copyInvite").textContent = "✓ Copied!";
  } catch {
    window.prompt("Copy this invite link:", url);
  }
});
document.querySelector("#messageForm").addEventListener("submit", event => {
  event.preventDefault();
  const input = document.querySelector("#messageInput");
  const text = input.value.trim();
  if (!text || !roomId) return;
  socket.emit("chat:send", { roomId, name: displayName, text });
  input.value = "";
  input.focus();
});
socket.on("chat:message", message => {
  if (message && roomId) renderMessage(message);
});
const initialRoom = new URLSearchParams(location.search).get("room");
if (initialRoom) {
  displayName = nameInput.value.trim() || "Guest";
  joinRoom(initialRoom);
}