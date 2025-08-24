import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import fetch from 'node-fetch';
import { Server as SocketIOServer } from 'socket.io';

import { createTwitchAdapter } from './adapters/twitch.js';
import { createYouTubeAdapter } from './adapters/youtube.js';
import { createKickAdapter } from './adapters/kick.js';

const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server, { cors: { origin: '*' } });

// Serve static UI
app.use(express.static('public'));

// ----------------------
// Initialize adapters
// ----------------------
const adapters = {
    twitch: createTwitchAdapter(io),
    youtube: createYouTubeAdapter(io),
    kick: null
};

// ----------------------
// Kick token storage
// ----------------------
const KICK_TOKEN_PATH = './kick_token.json';
let kickTokenData = null;

// Load saved token if exists
if (fs.existsSync(KICK_TOKEN_PATH)) {
    try {
        kickTokenData = JSON.parse(fs.readFileSync(KICK_TOKEN_PATH));
        console.log('[kick] Loaded token from file');
        adapters.kick = createKickAdapter(io, kickTokenData.access_token);
        adapters.kick.start();
    } catch (err) {
        console.warn('[kick] Failed to load token', err.message);
    }
}

// ----------------------
// Start Twitch & YouTube
// ----------------------
async function startAdapters() {
    // Loop through each adapter and start it (OOP: .start() method)
    for (const key of ['twitch', 'youtube']) {
        try {
            await adapters[key].start();
        } catch (e) {
            console.warn(`[${key}] failed to start:`, e.message);
        }
    }
}
startAdapters();

// ----------------------
// Kick OAuth routes
// ----------------------
app.get('/kick/auth', (req, res) => {
    const authUrl = `https://kick.com/oauth/authorize?client_id=${process.env.KICK_CLIENT_ID}&redirect_uri=${process.env.KICK_REDIRECT_URI}&response_type=code&scope=read:chat`;
    res.redirect(authUrl);
});

app.get('/kick/callback', async (req, res) => {
    const code = req.query.code;
    if (!code) return res.send('No code returned from Kick');

    try {
        const data = await exchangeCodeForToken(code);
        await initKickAdapter(data);
        res.send('Kick authorization complete! Chat should now appear.');
    } catch (err) {
        console.error('[kick] OAuth error:', err.message);
        res.send('Kick OAuth failed. Check server logs.');
    }
});

// ----------------------
// Exchange auth code for access token
// ----------------------
async function exchangeCodeForToken(code) {
    // Exchange OAuth code for Kick access token
    const res = await fetch('https://kick.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            client_id: process.env.KICK_CLIENT_ID,
            client_secret: process.env.KICK_CLIENT_SECRET,
            redirect_uri: process.env.KICK_REDIRECT_URI,
            grant_type: 'authorization_code',
            code
        })
    });
    const data = await res.json();
    if (!data.access_token) throw new Error('Failed to get access token');
    // Save token for future use
    kickTokenData = data;
    fs.writeFileSync(KICK_TOKEN_PATH, JSON.stringify(data));
    return data;
}

// ----------------------
// Initialize Kick adapter and start auto-refresh
// ----------------------
async function initKickAdapter(tokenData) {
    // Create and start Kick adapter (OOP: new object instance)
    adapters.kick = createKickAdapter(io, tokenData.access_token);
    adapters.kick.start();

    // Schedule token refresh before expiration
    if (tokenData.expires_in && tokenData.refresh_token) {
        const refreshInterval = (tokenData.expires_in - 60) * 1000; // 1 min before expiry
        setTimeout(refreshKickToken, refreshInterval);
    }
}

// ----------------------
// Refresh Kick token
// ----------------------
async function refreshKickToken() {
    try {
        // Request new access token using refresh token
        const res = await fetch('https://kick.com/oauth/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                client_id: process.env.KICK_CLIENT_ID,
                client_secret: process.env.KICK_CLIENT_SECRET,
                grant_type: 'refresh_token',
                refresh_token: kickTokenData.refresh_token
            })
        });
        const data = await res.json();
        if (!data.access_token) throw new Error('Failed to refresh token');
        // Save refreshed token
        kickTokenData = data;
        fs.writeFileSync(KICK_TOKEN_PATH, JSON.stringify(data));

        // Stop old adapter and start new one with refreshed token (OOP: replace object)
        adapters.kick.stop();
        adapters.kick = createKickAdapter(io, data.access_token);
        adapters.kick.start();

        // Schedule next refresh
        if (data.expires_in && data.refresh_token) {
            const refreshInterval = (data.expires_in - 60) * 1000;
            setTimeout(refreshKickToken, refreshInterval);
        }

        console.log('[kick] Token refreshed successfully');
    } catch (err) {
        console.error('[kick] Failed to refresh token:', err.message);
    }
}

// ----------------------
// Handle sending messages
// ----------------------
io.on('connection', socket => {
    socket.on('send', async ({ text, targets }) => {
        // Send message to selected platforms using each adapter's .say() method
        if (!text || !targets?.length) return;
        for (const t of targets) {
            try {
                if (t === 'twitch') {
                    // Twitch: send to first channel
                    const chan = (process.env.TWITCH_CHANNELS || '').split(',')[0]?.trim();
                    if (chan) await adapters.twitch?.say(chan, text);
                } else if (t === 'youtube') {
                    // YouTube: send (channel handled in adapter)
                    await adapters.youtube?.say(null, text);
                } else if (t === 'kick') {
                    // Kick: send to all configured channels
                    if (!adapters.kick) continue;
                    const kickChannels = (process.env.KICK_CHANNELS || '').split(',').map(c => c.trim());
                    for (const ch of kickChannels) {
                        await adapters.kick.say(ch, text);
                    }
                }
            } catch (e) {
                console.warn(`[send] ${t} failed:`, e.message);
            }
        }
    });
});

const PORT = process.env.PORT || 5173;
const HOST = process.env.HOST || '0.0.0.0';
server.listen(PORT, HOST, () => console.log(`Open Multichat UI → http://${HOST}:${PORT}`));
