import WebSocket from 'ws';
import { normalizeMessage } from '../lib/utils.js';

export function createKickAdapter(io, accessToken) {
    const channels = (process.env.KICK_CHANNELS || '')
        .split(',')
        .map(c => c.trim())
        .filter(Boolean);

    if (!channels.length) {
        console.warn('[kick] no channels specified; adapter disabled');
        return { start() { }, say() { }, stop() { } };
    }

    let sockets = {};      // { channelName: WebSocket }
    let messageQueue = {}; // { channelName: [messages] }
    let reconnectTimeouts = {}; // Keep track of scheduled reconnects

    channels.forEach(ch => messageQueue[ch] = []);

    // ----------------------
    // Connect to a channel WebSocket
    // ----------------------
    function connect(channel) {
        if (!accessToken) {
            console.warn(`[kick] missing access token; cannot connect to ${channel}`);
            return;
        }

        // Clear any previous reconnect attempt
        if (reconnectTimeouts[channel]) {
            clearTimeout(reconnectTimeouts[channel]);
            reconnectTimeouts[channel] = null;
        }

        const ws = new WebSocket(`wss://websockets.kick.com/viewer/v1/connect?token=${accessToken}`);

        ws.on('open', () => {
            console.log(`[kick] WebSocket opened for ${channel}`);
            ws.send(JSON.stringify({ type: 'join_channel', data: { channel } }));
        });

        ws.on('message', msg => {
            try {
                const data = JSON.parse(msg);
                // Log all incoming messages for debugging
                console.debug('[kick] Received message:', data);
                if (data.type === 'join_channel_success') {
                    console.log(`[kick] Successfully joined channel: ${channel}`);
                    // Flush queued messages
                    while (messageQueue[channel].length) {
                        const queuedMsg = messageQueue[channel].shift();
                        ws.send(JSON.stringify({ type: 'send_message', data: { channel, text: queuedMsg } }));
                        console.log(`[kick] Sent queued message to ${channel}:`, queuedMsg);
                    }
                }
                if (data.type === 'chat_message') {
                    const payload = normalizeMessage({
                        platform: 'kick',
                        channel,
                        authorName: data.data.user.username,
                        authorId: data.data.user.id,
                        message: data.data.text,
                        messageId: data.data.id,
                        isMod: data.data.user.roles?.includes('mod') || false,
                        isOwner: data.data.user.roles?.includes('owner') || false,
                        raw: data
                    });
                    io.emit('chat', payload);
                }
                if (data.type === 'error') {
                    console.error(`[kick] Error from server:`, data);
                }
            } catch (e) {
                console.warn('[kick] failed to parse message', e.message, msg);
            }
        });

        ws.on('close', (code, reason) => {
            console.log(`[kick] Disconnected from ${channel} (code: ${code}, reason: ${reason}), reconnecting in 5s`);
            reconnectTimeouts[channel] = setTimeout(() => connect(channel), 5000);
        });

        ws.on('error', err => {
            console.error('[kick] WebSocket error', err.message);
        });

        sockets[channel] = ws;
    }

    // Return the Kick adapter object (OOP: encapsulates all Kick chat logic)
    return {
        // Start: connect to all channels
        start() {
            // Connect to each channel using the connect() helper
            channels.forEach(connect);
        },

        // Say: send a message to a channel
        say(channel, text) {
            const ws = sockets[channel];
            if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'send_message', data: { channel, text } }));
                console.log(`[kick] Sent message to ${channel}:`, text);
            } else {
                messageQueue[channel].push(text);
                console.warn(`[kick] queued message for ${channel}, will send when connected`);
            }
        },

        // Stop: disconnect all channels and clear state
        stop() {
            // Close all WebSocket connections
            Object.values(sockets).forEach(ws => ws.close());
            sockets = {};
            // Clear message queues and reconnect timers
            channels.forEach(ch => {
                messageQueue[ch] = [];
                if (reconnectTimeouts[ch]) {
                    clearTimeout(reconnectTimeouts[ch]);
                    reconnectTimeouts[ch] = null;
                }
            });
        }
    };
}
