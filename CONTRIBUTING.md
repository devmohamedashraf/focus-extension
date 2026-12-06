# Contributing to Focus

Thanks for wanting to help. Focus is a small, free extension built by one person, so every bug report, fix and idea makes a real difference. You don't need to be an expert: telling me where it got in your way is already a contribution.

Be kind and patient with everyone here. Disagree with ideas, not people.

## Ways to help

- **Report a bug.** Open an issue with the *Bug report* form. Which site, what you expected and a screenshot help most.
- **Suggest an idea.** Use the *Feature request* form and describe the moment you lost focus, not only what to build.
- **Fix something.** Pick an issue, say you're on it, and open a pull request.
- **Spread the word.** Star the repo and show it to someone who keeps opening YouTube "for a second".

## Setting up

You need a Chromium browser, and Node 20+ to run the tests. There is nothing to install and nothing to build.

```bash
git clone https://github.com/devmohamedashraf/focus-extension.git
cd focus-extension
```

Open `chrome://extensions` (or `edge://extensions`, `brave://extensions`), turn on **Developer mode**, choose **Load unpacked** and pick the folder. After a change, click the reload icon on the extension. Changes to `background.js` need that reload; page changes only need the page reopened.

## Where things live

| File | What it holds |
| --- | --- |
| `background.js` | the service worker: sessions, blocking rules, the timer, notifications |
| `popup.*` | the toolbar popup |
| `blocked.*` | the page a blocked site redirects to |
| `dashboard.*` | Overview, Sessions, Sites and Settings |
| `lib.js` | helpers shared by the pages |
| `theme.*` | colours, light and dark mode, shared components |
| `tests/` | unit tests; `tests/load.mjs` runs a script in a sandbox so its functions can be tested |

## Before you open a pull request

1. Make one focused change. Smaller pull requests get reviewed faster.
2. Run the checks:
   ```bash
   npm test
   npm run check
   ```
3. Load it unpacked, start a short session and open a blocked site. Try light and dark mode.
4. For visual changes, add a before and after screenshot to the pull request.
5. Fill in the pull request template.

### Things to keep in mind

- Keep it plain: HTML, CSS and JavaScript with no build step and no dependencies, unless something clearly earns its place.
- Everything stays in the browser. Don't add tracking, analytics, accounts or network requests.
- Blocking must not catch lookalike sites (blocking `x.com` must not block `dropbox.com`). `tests/blocking.test.mjs` covers this; add a case if you touch `siteFilter`.

## Questions

Open an issue. And if Focus helps you, you can [buy me a coffee](https://ko-fi.com/devmohamedashraf).
