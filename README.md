
# Open Multichat

Open Multichat is a simple, unified chat platform for streamers. It lets you view and send messages to Twitch, YouTube, and Kick chats from a single, easy-to-use web interface.

## Features
- View messages from Twitch, YouTube, and Kick in one place
- Send messages to one or more platforms at once
- Modern, clean web UI (works great as an OBS dock)
- Easy setup and configuration

## Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) installed on your computer
- Accounts and chat access for Twitch, YouTube, and/or Kick

### Installation
1. Download or clone this repository to your computer.
2. Open a terminal in the project folder.
3. Run:
   ```
   npm install
   ```

### Configuration
1. Copy `.env.example` to `.env` and fill in your credentials (Twitch, YouTube, Kick).
2. For YouTube and Kick, you may need to set up API access and get tokens. See the comments in `.env` and the documentation below.

### Running the Server
1. In your terminal, run:
   ```
   node server.js
   ```
2. Open your browser and go to `http://localhost:5173` (or the port you set in `.env`).
3. You should see the chat UI. Connect your accounts and start chatting!

## Security & Privacy
- Your API keys and tokens are stored locally and never shared.
- Sensitive files (like `.env`, tokens, and secrets) are ignored by Git and will not be uploaded to GitHub.

## Troubleshooting
- Make sure Node.js is installed and up to date.
- Double-check your credentials in `.env`.
- If you have issues with Kick messaging, make sure your token is valid and you have joined the correct channel.
- For more help, check the logs in your terminal for error messages.

## Contributing
Pull requests and suggestions are welcome! If you have ideas for new features or want to support more platforms, feel free to open an issue or PR.

## License
This project is open source and free to use.
