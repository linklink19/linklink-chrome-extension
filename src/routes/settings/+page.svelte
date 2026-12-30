<script lang="ts">
    import { onMount, type Snippet } from 'svelte';
    import { account_forget } from '$lib/account/account_check.svelte';
    import Avatar from '$lib/account/Avatar.svelte';
    import { AccountSettings } from '$lib/api/openapi';
    import { error_text } from '$lib/api_request';
    import { bookmarks_import } from '$lib/bookmarks';
    import { WEBSITE_URL } from '$lib/constants';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import { account_settings_get, account_settings_save } from '$lib/save/inbox_api';
    import { account_info_store } from '$lib/stores.svelte';

    const account = $derived(account_info_store.value);
    let save_mode = $state<AccountSettings.save_mode | null>(null);
    let shortcut = $state<string | null>(null);
    let error = $state('');

    onMount(async () => {
        const commands = await chrome.commands.getAll();
        shortcut = commands.find(({ name }) => name === 'save_page')?.shortcut || 'None';
    });

    onMount(async () => {
        try {
            ({ save_mode } = await account_settings_get());
        } catch (reason) {
            error = error_text(reason);
        }
    });

    const { CONFIRM, AUTOMATIC } = AccountSettings.save_mode;

    async function save_mode_toggle() {
        const before = save_mode;
        save_mode = before === AUTOMATIC ? CONFIRM : AUTOMATIC;
        error = '';
        try {
            ({ save_mode } = await account_settings_save({ save_mode }));
        } catch (reason) {
            save_mode = before;
            error = error_text(reason);
        }
    }

    async function log_out() {
        await chrome.tabs.create({ url: `${WEBSITE_URL}/logout` });
        await account_forget();
    }
</script>

<!-- A `label` makes the complete row a part of its control. Its background has 8 px around the content (SE-2). -->
{#snippet setting(tag: 'label' | 'div', id: string, name: string, text: string, control: Snippet)}
    <svelte:element
        this={tag}
        class={[
            'flex min-h-11 items-center justify-between gap-6',
            tag === 'label' && '-m-2 cursor-pointer rounded-box p-2 hover:bg-base-200'
        ]}
    >
        <span class="flex min-w-0 flex-col gap-1">
            <span id="{id}-name">{name}</span>
            <span id="{id}-text" class="text-sm text-base-content/70">{text}</span>
        </span>
        <span class="flex shrink-0 items-center gap-3">{@render control()}</span>
    </svelte:element>
{/snippet}

{#snippet save_mode_control()}
    <input
        type="checkbox"
        class={['toggle', save_mode === null && 'invisible']}
        disabled={save_mode === null}
        checked={save_mode === AUTOMATIC}
        aria-labelledby="save-mode-name"
        aria-describedby="save-mode-text"
        onchange={save_mode_toggle}
    />
{/snippet}

<!-- Safari has no page for the shortcuts that an extension can open. -->
{#snippet shortcut_value()}
    <kbd class={['kbd h-8 px-3 text-sm', shortcut === null && 'invisible']}>{shortcut ?? 'None'}</kbd>
{/snippet}

{#snippet shortcut_control()}
    <kbd class={['kbd h-8 px-3 text-sm', shortcut === null && 'invisible']}>{shortcut ?? 'None'}</kbd>
    <button
        type="button"
        class="btn-row bg-base-200 px-4"
        aria-label="Change the shortcut…"
        onclick={() =>
            __BROWSER_NAME__ === 'firefox'
                ? chrome.commands.openShortcutSettings()
                : chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })}
    >
        Change…
    </button>
{/snippet}

{#snippet bookmarks_control()}
    <button type="button" class="btn-row bg-base-200 px-4" onclick={bookmarks_import}>Import bookmarks</button>
{/snippet}

<div class="flex h-full flex-col gap-4 px-6 pt-4">
    <h1 class="flex h-10 shrink-0 items-center text-xl font-bold">Settings</h1>

    {#if account}
        <section class="flex min-h-11 items-center gap-3 border-b pb-6" aria-label="Account">
            <Avatar {account} size="size-11" />
            <div class="flex min-w-0 grow flex-col gap-1 pr-3">
                <p class="truncate" title={account.name}>{account.name}</p>
                <p class="truncate text-sm text-base-content/70" title={account.email}>{account.email}</p>
            </div>
            <button type="button" class="btn-row bg-base-200 px-4" onclick={log_out}>Log out</button>
        </section>
    {/if}

    <section class="flex flex-col gap-6" aria-label="Saving">
        {@render setting(
            'label',
            'save-mode',
            'Move links without asking',
            'On: a new link goes to the list that fits, and you can take it back. Off: it goes to your inbox, with a suggestion.',
            save_mode_control
        )}
        {@render setting(
            'div',
            'shortcut',
            'Shortcut',
            'Saves the website to your inbox.',
            __BROWSER_NAME__ === 'safari' ? shortcut_value : shortcut_control
        )}
        <!-- The Chrome Web Store wants this notice before the click, because the import page starts at once. -->
        {@render setting(
            'div',
            'bookmarks',
            'Browser bookmarks',
            'Sends their names, addresses and folders to LinkLink to make private lists. AI from Cloudflare can sort them, and our server opens the links to find dead ones.',
            bookmarks_control
        )}
        <ErrorText text={error} />
    </section>
</div>
