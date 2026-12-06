<div align="center">
  <img src="assets/icon.svg" alt="" width="112">
  <h1>Focus</h1>
  <p>
    Pick the one thing. Distracting sites stay blocked until it's done.<br>
    Free, open source, no account.
  </p>
  <p>
    <a href="../../releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/devmohamedashraf/focus-extension?style=flat-square&color=2f4bd0&label=release"></a>
    <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/devmohamedashraf/focus-extension?style=flat-square&color=2f4bd0"></a>
    <img alt="No build step" src="https://img.shields.io/badge/build-none-2f4bd0?style=flat-square">
    <img alt="Chrome, Edge and Brave" src="https://img.shields.io/badge/Chrome%20%C2%B7%20Edge%20%C2%B7%20Brave-supported-2f4bd0?style=flat-square">
  </p>
  <p>
    <a href="../../releases/latest"><strong>Download</strong></a> &nbsp;·&nbsp;
    <a href="#features"><strong>Features</strong></a> &nbsp;·&nbsp;
    <a href="CONTRIBUTING.md"><strong>Contributing</strong></a>
  </p>
  <a href="https://ko-fi.com/devmohamedashraf"><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.ko-fi.com/cdn/brandasset/v2/support_me_on_kofi_beige.png"><img alt="Support me on Ko-fi" src="https://storage.ko-fi.com/cdn/brandasset/v2/support_me_on_kofi_dark.png" height="44"></picture></a>
</div>
<br>

A browser extension for doing one thing at a time. Say what you're working on and for how long, and the sites that usually pull you away stay closed until the timer runs out. When it does, you get a notification and the sites open again.

![Focus: eyes on the one thing](docs/social-preview.png)

## Features

- **One intention per session.** Type what you're doing, or pick a quick name like Coding or Reading, set the length and start.
- **Sites stay blocked while you work.** YouTube, X, Instagram, Reddit and a few others are blocked by default, with their subdomains. Add or remove any site.
- **A calm blocked page.** It reminds you what you said you'd do and how long is left, with a way back to work.
- **Unblock on purpose, not by reflex.** The unblock button waits a few seconds before it works, and only opens the site for a few minutes.
- **Strict mode** for when you mean it: no unblocking and no ending a session early.
- **See where the time goes.** Focused time per day, a daily goal, your streak, completed and ended-early sessions, and which sites pulled at you most.
- **Your data stays yours.** Everything lives in your browser. Export sessions as CSV or everything as JSON.
- **Make the blocked page yours.** Your own headline and reminders, and choose what it shows.
- **Light and dark themes, and seven accent colours.**

### Start a session, and the feeds stay closed

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/feature-session-dark.png">
  <img alt="The page YouTube turns into during a session, next to the Focus popup with 14:56 left" src="docs/screenshots/feature-session.png">
</picture>

### See where the time goes

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/feature-dashboard-dark.png">
  <img alt="The Focus dashboard with focused time per day against the goal, next to the popup" src="docs/screenshots/feature-dashboard.png">
</picture>

More screenshots of each part, in light and dark, are in [`docs/screenshots`](docs/screenshots).

## Install

Focus isn't on the Chrome Web Store yet. Until it is:

1. Download `focus-<version>.zip` from the [latest release](../../releases/latest) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and pick the unzipped folder.

## Tech stack

- Plain HTML, CSS and JavaScript. No framework, no build step: the repo is the extension.
- Chrome Extension Manifest V3: a background service worker, `declarativeNetRequest` rules for blocking, `chrome.alarms` for the timer.

## Development

```bash
git clone https://github.com/devmohamedashraf/focus-extension.git
```

Load the folder itself as an unpacked extension. After a change, reload it on the extensions page.

```bash
npm test          # unit tests (node --test, no dependencies)
npm run check     # manifest and file references
npm run icons     # render assets/icon*.svg to icons/*.png
npm run package   # zip the extension as focus-<version>.zip
```

## Browsers

Focus runs in Chrome and in the browsers built on it: Microsoft Edge, Brave, Opera, Vivaldi and Arc. Load the folder the same way from each browser's own extensions page (`edge://extensions`, `brave://extensions`, …). Firefox and Safari are not supported yet.

## Project structure

| File | What it does |
| --- | --- |
| `background.js` | the service worker: sessions, blocking rules, the timer, notifications |
| `popup.*` | the toolbar popup where you start and end a session |
| `blocked.*` | the page a blocked site redirects to |
| `dashboard.*` | Overview, Sessions, Sites and Settings |
| `lib.js` | helpers shared by the pages: storage, stats, the select menu |
| `theme.*` | colours, light and dark mode, shared components |
| `assets/icon.svg` | the logo, the owl's head on its tile; `icons/` is rendered from it by `scripts/icons.sh` |
| `tests/` | unit tests |
| `docs/` | the screenshots in this README |

## Releasing

Bump `version` in `manifest.json` and `package.json`, commit, then push a tag that matches it:

```bash
git tag v1.0.0 && git push origin v1.0.0
```

The Release workflow runs the tests and publishes a GitHub release with the zip attached.

## Contributing

Bug reports, ideas and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for how to set up and where things live.

## Support

Focus is free and has no account or subscription. If it helps you, you can buy me a coffee on [Ko-fi](https://ko-fi.com/devmohamedashraf).

## License

[MIT](LICENSE) © Mohamed Ashraf

Site logos in `icons/sites` come from [svgl](https://svgl.app). They are trademarks of their owners, are used only to label sites in the list, and are not covered by the MIT license. Focus is not affiliated with or endorsed by any of these companies.
