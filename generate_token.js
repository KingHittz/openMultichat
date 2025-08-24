import fs from 'fs';
import { google } from 'googleapis';

const SCOPES = ['https://www.googleapis.com/auth/youtube.readonly'];
const CREDENTIALS_PATH = './client_secret.json';
const TOKEN_PATH = './youtube_token.json';

// Load client credentials
const creds = JSON.parse(fs.readFileSync(CREDENTIALS_PATH));
const { client_id, client_secret, redirect_uris } = creds.installed;
const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);

// Replace this with the code from the URL you got
const code = '4/0AVMBsJjamUTBOh7TFLqo6VN0QF9d5UXn0WWJ1Y01iRbL8I-51jIqTiS9CVADk_p7OmNDLg';

oAuth2Client.getToken(code, (err, token) => {
    if (err) return console.error('Error retrieving access token', err);
    fs.writeFileSync(TOKEN_PATH, JSON.stringify(token, null, 2));
    console.log('Token stored to', TOKEN_PATH);
});
