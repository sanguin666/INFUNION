# Backlog

Things that are decided and waiting on something outside the code.

## Turn the store links back on when the apps are published

**Waiting on:** the member app being live on both the App Store and Google Play (not before January 2027).

Until then (Seb, 4 Dec 2026), a community's website (`/c/<slug>`) and the landing's "Join my community" section send people to the web app, [web.infunion.app](https://web.infunion.app), opened straight on their community through `?token=<community code>`. The store badges and links are still in the code, switched off.

The day both stores list the app:

1. Set `STORE_APPS_LIVE = true` in `backend/src/community-site/site-render.ts`. "Join" and the QR code on community websites then lead to the landing again (`infunion.app/?token=…#join`), and the App Store and Google Play badges come back.
2. Set `STORE_APPS_LIVE = true` in `landing/assets/main.js`. The join section shows the store badges and the community code again instead of the web app button.
3. Put the real store addresses on the badges (today they point at the join link, or are plain "coming soon" labels on the landing), and update the store wording in `landing/assets/i18n.js` (`joinPara`, `joinAppStore`, `joinGooglePlay`, `joinFallbackNote`), then run `node landing/tools/build-languages.js`.
4. Decide whether the web app keeps opening `?token=` links (`app/src/web/linkToken.ts`); it does no harm to leave it.
