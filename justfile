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

# Build the Chrome Web Store version in build/.
build:
    LINKLINK_SITE=production pnpm build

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
