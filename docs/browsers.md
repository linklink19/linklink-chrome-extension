# Browsers

One source makes the extension for all browsers. `manifest.js` and `__BROWSER_NAME__` in the code have the differences.

| Browser | Build | Folder | Store |
|---|---|---|---|
| Chrome, Brave, Vivaldi, Arc | `just build` | `build/` | Chrome Web Store |
| Edge | `just build` | `build/` | Chrome Web Store, or Edge Add-ons |
| Opera | `just build` | `build/` | Chrome Web Store with an add-on from Opera, or Opera Add-ons |
| Firefox 140 or later | `just build-firefox` | `build-firefox/` | Firefox Add-ons |
| Safari 17 or later on the Mac | `just build-safari` | `build-safari/`, app in `build-safari-app/` | Mac App Store |

**Safari is not ready for users:** the login does not work there. See [Login in Safari](#login-in-safari).

## Test a build

The dev builds use dev.linklink.ink and have a red icon. Log in on that site in the same browser.

| Browser | Build | Load |
|---|---|---|
| Edge, Brave, Opera, Vivaldi, Arc | `just dev` | As in Chrome: `chrome://extensions`, "Developer mode", "Load unpacked", folder `build-dev` |
| Firefox | `just dev-firefox` | `about:debugging#/runtime/this-firefox`, "Load Temporary Add-on…", file `build-firefox-dev/manifest.json` |
| Safari | `just dev-safari` | See below |

Firefox removes a temporary add-on when it closes.

Safari:

1. Open `build-safari-dev-app/LinkLink.app` one time, then close it.
2. In the settings of Safari, under Advanced, turn on "Show features for web developers".
3. Under Developer, turn on "Allow unsigned extensions". Safari asks for your password, and turns this off when it closes.
4. Under Extensions, turn on "LinkLink Dev", then permit the access to `dev-api.linklink.ink`.

## Publish

1. Set the version in `static/manifest.json` and commit. The source file for Mozilla has only what is in the last commit.
2. Run `just package`. It writes these files to `package/`:

| File | For |
|---|---|
| `linklink-chrome-<version>.zip` | Chrome Web Store, Edge Add-ons, Opera Add-ons |
| `linklink-firefox-<version>.zip` | Firefox Add-ons |
| `linklink-source-<version>.zip` | The reviewers of Mozilla |

### Chrome Web Store

1. Run `just package --upload-to-store`. It runs the checks, builds, makes the screenshots and uploads the ZIP file as a
   draft. At the end, it shows the changed permissions, the folder of the screenshots and the address of the dashboard.
2. If the screenshots changed, upload them in the dashboard. The store has no other way for them.
3. If a permission is new, give the reason under "Privacy".
4. Click "Submit for review".

The command works only for the last commit of `main` on GitHub, without open changes, and with a version that is higher than
the one of the users. It stops while a different version is in review. It needs `just` 1.51 or later.

`store/screenshots.ts` has the views, the titles and the sample data of the screenshots. The picture of the import is from
the page on linklink.ink, so a new version of that page must be online first.

Do this one time:

1. Turn on 2-step verification for the Google account of the store.
2. In the [Google Cloud Console](https://console.cloud.google.com), open the project for publishing. It is not the project
   of the Google login. Enable "Chrome Web Store API" and "IAM Service Account Credentials API".
3. Make a service account in it, without permissions and without a key.
4. On the page of the service account, under "Principals with access", give your own account the role "Service Account
   Token Creator".
5. In the dashboard, add the email of the service account.
6. Run `brew install --cask gcloud-cli`, then `gcloud auth login`.
7. Write the file `.env` in this folder. Git ignores it. The publisher id is in the dashboard under Publisher > Settings.

   ```
   STORE_PUBLISHER_ID=...
   STORE_SERVICE_ACCOUNT=...@....iam.gserviceaccount.com
   ```

There is no key on the computer: `gcloud` gets access for one hour each time.

### Edge

- An account in the [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge) is free. A review takes up to 7 business days.
- The upload is not necessary: Edge installs from the Chrome Web Store after the user permits other stores.
- The extension gets a different id in this store. The website knows only the id of the Chrome Web Store.

### Opera

- Upload at [addons.opera.com/developer](https://addons.opera.com/developer/). A person at Opera does the review.
- The upload is not necessary: users can add "Install Chrome Extensions" from Opera, then use the Chrome Web Store.

### Firefox

1. Make an account at [addons.mozilla.org/developers](https://addons.mozilla.org/developers/). It is free.
2. Upload `linklink-firefox-<version>.zip` and select Firefox for desktop only.
3. Answer yes to the question about the source code, and upload `linklink-source-<version>.zip`.
4. Give these notes to the reviewer: "Needs Node 26, pnpm 11 and just. Run `just install`, then `just build-firefox`. The result is in `build-firefox/`."

- Mozilla builds the source and compares the files. So two builds of the same source are equal.
- The id `extension@linklink.ink` in `manifest.js` cannot change after the first upload.
- At the installation, Firefox tells the user which data goes to LinkLink: `data_collection_permissions` in `manifest.js`.

### Safari

Do this only after the login works.

1. Run `just build-safari`.
2. Open `safari/LinkLink.xcodeproj`. Select your team under "Signing & Capabilities" for both targets.
3. In App Store Connect, add macOS to the app `ink.linklink.app`, which is also the iPhone app.
4. In Xcode, select Product > Archive, then Distribute App.

This needs the Apple Developer Program (99 USD for each year) and a review.

## Differences

| | Chrome | Firefox | Safari |
|---|---|---|---|
| Background | Service worker | The same file as a background page | Service worker |
| `host_permissions` | Only the host counts | Only the host counts | The path counts, so it ends in `/*` |
| Website asks if the extension is installed | Yes | Not possible | Possible, but with a different id |
| "Import bookmarks" | Gives them to the website after the click | Opens the import page, which takes a file | Opens the import page, which takes a file |
| "Change…" for the shortcut | `chrome://extensions/shortcuts` | Page of Firefox for shortcuts | No button: Safari has no such page |
| Popup opens by itself after a save | Since 127 | Since 149. Before that, the badge stays | Yes |
| `action.getUserSettings` | Yes | Yes | Not there. The badge counts as visible |

## Login in Safari

```text
website --login--> cookie of api.linklink.ink (SameSite=strict)
                      |
                      +--> popup in Chrome, Edge, Brave, Opera, Firefox: arrives
                      +--> popup in Safari: does not arrive
```

- WebKit sends no cookies with the requests of an extension:
  [bug 260676](https://bugs.webkit.org/show_bug.cgi?id=260676), open since 2023.
- `SameSite=None` does not help, and it makes the login less safe.
- So the popup in Safari always shows "Log in to save websites". The login on the website stays as it is.

The smallest solution has two parts:

1. **API:** accept the token also from the header `Authorization: Bearer`, next to the cookie. For a request with this
   header, `POST /auth/refresh-tokens` gives the new token in its answer, because Safari does not store its cookies.
2. **Extension, only for Safari:** the permission `cookies`. The extension reads `auth_token` and `refresh_token` with
   `chrome.cookies` and sends them in this header. `OpenAPI.TOKEN` of the API client does this.

Before you build this, check in Safari that `chrome.cookies` gives these cookies, because they are `HttpOnly`.

## Why the Safari project is here

- The Mac needs its own app around the extension. The iPhone app cannot contain it.
- The extension comes from this repository, so one command builds both. Xcode copies `build-safari/` into the app.
- `safari/` comes from `safari-web-extension-converter` of Apple, without the list of files, because their names change.
- iPhone and iPad are not included:
  - The share menu of the iPhone app saves links there already.
  - The popup is 560 px wide, and an iPhone has 375 px.
  - iOS has no `chrome.contextMenus`, so the background file stops with an error.
- To add them later: a new target "Safari Extension" in the iPhone app, with the same script "Copy the extension".
