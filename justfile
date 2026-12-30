version := `node --print "require('./static/manifest.json').version"`

default:
    @just --list

install:
    pnpm install --frozen-lockfile

# Build LinkLink Dev in build-dev/ for dev.linklink.ink.
dev:
    pnpm build:dev

# Rebuild LinkLink Dev on changes. Reload the extension in Chrome.
watch:
    pnpm exec nodemon --watch src --watch static --watch static-dev --watch site.js \
        --ext json,ts,js,css,html,svelte,png --exec 'pnpm build:dev'

# Build the Chrome Web Store version in build/. It is also for Edge, Brave, Opera, Vivaldi and Arc.
build:
    LINKLINK_SITE=production pnpm build

# Build the version for Firefox in build-firefox/.
build-firefox:
    LINKLINK_BROWSER=firefox LINKLINK_SITE=production pnpm build

# Build LinkLink Dev for Firefox in build-firefox-dev/.
dev-firefox:
    LINKLINK_BROWSER=firefox LINKLINK_SITE=dev pnpm build

# Build the version for Safari in build-safari/ and its Mac app in build-safari-app/. Needs Xcode.
build-safari:
    LINKLINK_BROWSER=safari LINKLINK_SITE=production pnpm build
    just safari-app build-safari ink.linklink.app

# Build LinkLink Dev for Safari in build-safari-dev/ and its Mac app in build-safari-dev-app/. Needs Xcode.
dev-safari:
    LINKLINK_BROWSER=safari LINKLINK_SITE=dev pnpm build
    just safari-app build-safari-dev ink.linklink.app.dev

# The signature `-` is for this Mac only and needs no Apple account.
[private]
safari-app folder app_id:
    echo "MARKETING_VERSION = {{ version }}\nCURRENT_PROJECT_VERSION = {{ version }}" > safari/Version.xcconfig
    xcodebuild -quiet -project safari/LinkLink.xcodeproj -scheme LinkLink -configuration Release \
        -destination 'generic/platform=macOS' -derivedDataPath .svelte-kit/safari \
        CONFIGURATION_BUILD_DIR="$PWD/{{ folder }}-app" EXTENSION_FOLDER={{ folder }} APP_ID={{ app_id }} \
        CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- build

# Make the files for the stores in package/: Chrome (also Edge and Opera), Firefox, and the source for Mozilla.
[arg("is_uploaded", long="upload-to-store", value="true", help="Also make screenshots and upload the Chrome file as a draft")]
package is_uploaded="false": (_store-check is_uploaded) build build-firefox
    mkdir -p package
    rm -f package/linklink-*-{{ version }}.zip
    cd build && zip --quiet --recurse-paths ../package/linklink-chrome-{{ version }}.zip .
    cd build-firefox && zip --quiet --recurse-paths ../package/linklink-firefox-{{ version }}.zip .
    git archive --output package/linklink-source-{{ version }}.zip HEAD
    {{ if is_uploaded == "true" { "just _store-upload" } else { "" } }}

_store-upload:
    node store/screenshots.ts package/screenshots-{{ version }}
    node store/main.ts upload package/linklink-chrome-{{ version }}.zip package/screenshots-{{ version }}

# The questions to the store come first, because the checks need some minutes.
_store-check is_uploaded:
    {{ if is_uploaded == "true" { "node store/main.ts check && just check" } else { "" } }}

# Check types, formatting and code, then run the unit and browser tests.
check: types lint test test-browser

types:
    pnpm check

lint:
    pnpm lint

test:
    pnpm test

# Run the popup in Chrome against a fake API.
test-browser:
    pnpm test:browser
