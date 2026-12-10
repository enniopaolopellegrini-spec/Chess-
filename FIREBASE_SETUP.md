# Enable online chess

1. Create a Firebase project and register a Web app.
2. In Authentication, enable **Anonymous** sign-in.
3. Create a **Realtime Database** and publish the current rules from `database.rules.json`. Re-publish them if you already set up the database.
4. Copy the Web app config from Project settings into `firebase-config.js` as the value of `window.FIREBASE_CONFIG`. Include the Realtime Database `databaseURL`; keep this file as a regular script, not an ES module.
5. Publish the files to GitHub Pages. Open the HTTPS site, choose **Create game**, then send the invite link to the other player. The other player can also enter the six-character room code.

The Firebase Web app config is public by design; room access is controlled by the Realtime Database rules and anonymous user IDs. The rules permit participants to update game state, so they are intended for casual play, not a tamper-proof competitive service.
