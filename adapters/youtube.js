import fs from 'fs'
import readline from 'readline'
import { google } from 'googleapis'
import { normalizeMessage } from '../lib/utils.js'

// Scopes for read-only access to YouTube Live Chat
const SCOPES = ['https://www.googleapis.com/auth/youtube.readonly']

// Paths for credentials and token
const TOKEN_PATH = process.env.YOUTUBE_TOKEN_PATH || './youtube_token.json'
const CREDENTIALS_PATH = process.env.YOUTUBE_CLIENT_SECRET || './client_secret.json'

export function createYouTubeAdapter(io) {
    let liveChatId = null      // active live chat ID
    let pollTimer = null       // interval timer for polling messages
    let nextPageToken = null   // pagination token
    let youtube = null         // Google API client

    // Initialize OAuth client, handles first-time token generation
    async function initOAuth() {
        if (!fs.existsSync(CREDENTIALS_PATH)) {
            console.warn('[youtube] missing OAuth credentials, adapter disabled')
            return false
        }

        let creds
        try {
            creds = JSON.parse(fs.readFileSync(CREDENTIALS_PATH))
        } catch {
            console.warn('[youtube] invalid credentials JSON, adapter disabled')
            return false
        }

        const { client_id, client_secret, redirect_uris } = creds.installed
        const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0])

        // If token exists, load it
        if (fs.existsSync(TOKEN_PATH)) {
            try {
                oAuth2Client.setCredentials(JSON.parse(fs.readFileSync(TOKEN_PATH)))
            } catch {
                console.warn('[youtube] invalid token JSON, first-time auth required')
                await getNewToken(oAuth2Client)
            }
        } else {
            // No token exists, first-time auth
            await getNewToken(oAuth2Client)
        }

        youtube = google.youtube({ version: 'v3', auth: oAuth2Client })
        return true
    }

    // Function to get new OAuth token
    async function getNewToken(oAuth2Client) {
        const authUrl = oAuth2Client.generateAuthUrl({
            access_type: 'offline',
            scope: SCOPES
        })

        console.log('[youtube] visit this URL to authorize the app:\n', authUrl)

        // Ask user to paste the code from the browser
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        })

        const code = await new Promise(resolve => {
            rl.question('[youtube] Enter the code here: ', answer => {
                rl.close()
                resolve(answer.trim())
            })
        })

        const token = await oAuth2Client.getToken(code)
        oAuth2Client.setCredentials(token.tokens)
        fs.writeFileSync(TOKEN_PATH, JSON.stringify(token.tokens, null, 2))
        console.log('[youtube] token saved to', TOKEN_PATH)
    }

    // Fetch the liveChatId of the active broadcast
    async function fetchLiveChatId() {
        if (!youtube) return

        try {
            const res = await youtube.liveBroadcasts.list({
                part: ['snippet'],
                broadcastStatus: 'active',
                broadcastType: 'all'
            })

            const item = res.data.items?.[0]
            if (!item) {
                console.warn('[youtube] no active live broadcast found')
                liveChatId = null
                return
            }

            liveChatId = item.snippet.liveChatId
            console.log('[youtube] liveChatId resolved', liveChatId)
        } catch (e) {
            console.warn('[youtube] fetchLiveChatId error', e.message)
        }
    }

    // Poll live chat messages
    async function poll() {
        if (!liveChatId) return

        try {
            const res = await youtube.liveChatMessages.list({
                part: ['snippet', 'authorDetails'],
                liveChatId,
                pageToken: nextPageToken || undefined
            })

            nextPageToken = res.data.nextPageToken
            const items = res.data.items || []

            for (const it of items) {
                const payload = normalizeMessage({
                    platform: 'youtube',
                    channel: 'youtube',
                    authorName: it.authorDetails?.displayName,
                    authorId: it.authorDetails?.channelId,
                    message: it.snippet?.displayMessage,
                    messageId: it.id,
                    isMod: !!it.authorDetails?.isChatModerator,
                    isOwner: !!it.authorDetails?.isChatOwner,
                    isSubscriber: !!it.authorDetails?.isChatSponsor,
                    raw: it
                })

                io.emit('chat', payload)
            }
        } catch (e) {
            console.warn('[youtube] poll error', e.message)
        }
    }

    // Return the YouTube adapter object (OOP: encapsulates all YouTube chat logic)
    return {
        // Start: authenticate and begin polling live chat
        async start() {
            const ok = await initOAuth();
            if (!ok) return;

            await fetchLiveChatId();
            if (!liveChatId) return;

            await poll();
            pollTimer = setInterval(poll, 2500); // poll every 2.5 seconds
            console.log('[youtube] polling started');
        },

        // Say: not implemented for YouTube (read-only)

        async say(_channel, _text) {
            // YouTube chat sending is not supported in this adapter
        },

        // Stop: stop polling live chat
        async stop() {
            if (pollTimer) clearInterval(pollTimer)
        }
    }
}
