import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import typescript from 'typescript-eslint';

import svelteConfig from './svelte.config.js';

export default typescript.config(
    {
        ignores: ['.claude/worktrees/', '.svelte-kit/', 'build/', 'build-*/', 'node_modules/', 'src/lib/api/openapi/']
    },
    js.configs.recommended,
    ...typescript.configs.recommended,
    ...svelte.configs.recommended,
    prettier,
    ...svelte.configs.prettier,
    // The extension has no base path, so `resolve()` around each link adds nothing.
    { rules: { 'svelte/no-navigation-without-resolve': 'off' } },
    {
        languageOptions: {
            globals: { ...globals.browser, ...globals.node, ...globals.webextensions, __BROWSER_NAME__: 'readonly' }
        }
    },
    {
        files: ['**/*.svelte', '**/*.svelte.ts'],
        languageOptions: { parserOptions: { parser: typescript.parser, svelteConfig } }
    }
);
