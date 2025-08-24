import tmi from 'tmi.js';
import { normalizeMessage } from '../lib/utils.js';

export function createTwitchAdapter(io) {
    const username = process.env.TWITCH_USERNAME?.trim();
    const password = process.env.TWITCH_OAUTH?.trim();
    const channels = (process.env.TWITCH_CHANNELS || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

    // Detailed missing env logging
    if (!username || !password || channels.length === 0) {
        console.warn('[twitch] missing env; adapter disabled');
        if (!username) console.warn('[twitch] TWITCH_USERNAME is missing');
        if (!password) console.warn('[twitch] TWITCH_OAUTH is missing');
        if (channels.length === 0) console.warn('[twitch] TWITCH_CHANNELS is empty');
        return { start() { }, say() { }, stop() { } };
    }

    const client = new tmi.Client({
        options: { skipMembership: false },
        connection: { reconnect: true, secure: true },
        identity: { username, password },
        channels
    });

    client.on('message', (channel, tags, msg, self) => {
        if (self) return;

        const payload = normalizeMessage({
            platform: 'twitch',
            channel: channel.replace('#', ''),
            authorName: tags['display-name'] || tags.username,
            authorId: tags['user-id'],
            message: msg,
            messageId: tags.id,
            isMod: !!tags.mod,
            isOwner: tags.badges?.broadcaster === '1',
            isSubscriber: !!tags.subscriber,
            raw: { tags }
        });

        io.emit('chat', payload);
    });

    client.on('connected', () => console.log('[twitch] connected'));
    client.on('disconnected', () => console.log('[twitch] disconnected'));

    // Return the Twitch adapter object (OOP: encapsulates all Twitch chat logic)
    return {
        // Start: connect to Twitch chat
        async start() {
            await client.connect();
        },

        // Say: send a message to a Twitch channel
        async say(channel, text) {
            try {
                await client.say(channel, text);
            } catch (e) {
                console.warn('[twitch] say failed', e.message);
            }
        },

        // Stop: disconnect from Twitch chat
        async stop() {
            try {
                await client.disconnect();
            } catch (_) {
                // Ignore errors on disconnect
            }
        }
    };
}
