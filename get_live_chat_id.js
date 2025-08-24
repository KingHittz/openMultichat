import fs from 'fs';
import { google } from 'googleapis';

const TOKEN_PATH = './youtube_token.json';
const CREDENTIALS_PATH = './client_secret.json';

const creds = JSON.parse(fs.readFileSync(CREDENTIALS_PATH));
const { client_id, client_secret, redirect_uris } = creds.installed;

const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);
oAuth2Client.setCredentials(JSON.parse(fs.readFileSync(TOKEN_PATH)));

const youtube = google.youtube({ version: 'v3', auth: oAuth2Client });

async function getLiveChatId() {
    const res = await youtube.liveBroadcasts.list({
        part: ['snippet'],
        broadcastStatus: 'active', // only currently live
        broadcastType: 'all'
    });

    const broadcast = res.data.items?.[0];
    if (!broadcast) {
        console.log('No active live broadcast found');
        return;
    }

    const liveChatId = broadcast.snippet.liveChatId;
    console.log('Live Chat ID:', liveChatId);
}

getLiveChatId();
