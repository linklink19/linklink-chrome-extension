# linklink.ink Chrome Extension

A browser extension for [linklink.ink](https://linklink.ink/). Save and share lists of links, linklink.

To save a website: open the popup and press Enter, use the shortcut (Alt+Shift+S), or right-click a website or a link.

To check, `pnpm check`, `pnpm lint` and `pnpm test`.

## Builds

| Command | Folder | Site | Name in Chrome |
| --- | --- | --- | --- |
| `pnpm build` | `build` | linklink.ink | LinkLink |
| `pnpm build:dev` | `build-dev` | dev.linklink.ink | LinkLink Dev (red icon) |

`site.js` has the addresses. Only `build` is for the Chrome Web Store.

## Install the dev version

1. Run `pnpm install`, then `pnpm build:dev`.
2. Open `chrome://extensions` in Chrome.
3. Turn on "Developer mode" at the top right.
4. Click "Load unpacked" and select the folder `build-dev`.
5. Click the puzzle icon in the toolbar of Chrome, then the pin next to "LinkLink Dev".
6. Log in on [dev.linklink.ink](https://dev.linklink.ink/login) in the same Chrome profile. The extension uses this login.

The version from the store can stay installed. It has its own login on linklink.ink.

**Update:** run `pnpm install` and `pnpm build:dev` again. Then click the reload arrow on the "LinkLink Dev" card in `chrome://extensions`.

**Shortcut:** Chrome gives Alt+Shift+S to only one extension. If both versions are installed, open `chrome://extensions/shortcuts` and set the shortcut for the version that you want.

## Development

`pnpm devext` builds `build` again after each change. After a change of the manifest, click the reload arrow in `chrome://extensions`.
