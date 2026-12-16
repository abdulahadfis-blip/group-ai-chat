# AI Squad Studios — Group AI Chat

A starter web app for a shared chat room. A person creates a room, shares its invite URL, and other people can join in their browsers. When someone sends a message, the server asks each configured AI provider in sequence and posts its answer into the same chat.

## What it does

- Create a room and get a shareable link.
- Join a room using its link or room code.
- Live messages using Socket.IO.
- Optional ChatGPT (OpenAI API), Gemini, and ZAI provider connections.
- AIs receive recent chat history, so each can build on what the others said.
- API keys stay on the server; they are never sent to the browser.

## Requirements

- Node.js 20 or newer.
- API keys for whichever AI providers you want to enable.
- A trusted adult should help with provider accounts, API billing, and deployment settings.

## Run locally

1. Download/clone this repository.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env`.
4. Add your provider API keys to `.env`. Leave a provider blank if you do not want to enable it.
5. Start the app:

   ```bash
   npm start
   ```

6. Open http://localhost:3000

## Deploy

Deploy to a Node.js host that supports long-running servers and WebSockets. Set the environment variables in the hosting dashboard. Do not put API keys in frontend files, public settings, or GitHub.

A static-only host cannot run this app's Socket.IO server. Use a Node-compatible service (for example, a platform that supports persistent Node web services and WebSockets).

## Important MVP limitations

- Rooms and chat history are held in server memory. They disappear when the server restarts and are not shared across multiple server instances.
- Anyone with a room link can join; treat links as invitations and only share them with people you trust.
- This is a starter project, not a hardened public chat service. Add persistent storage, room expiry, abuse controls, and authentication before opening it widely.
- Provider API usage may cost money. Check pricing with a trusted adult before enabling paid services.
- AI providers are called by this app's server; they do not independently open a browser link or sign into the room.

## Environment variables

See `.env.example` for all supported settings.

## License

Add a license if you decide how you want others to reuse this project.
