<script lang="ts">
    import { onMount, type Snippet } from 'svelte';
    import { account_forget } from '$lib/account/account_check.svelte';
    import Avatar from '$lib/account/Avatar.svelte';
    import { AccountSettings } from '$lib/api/openapi';
    import { error_text } from '$lib/api_request';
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

{#snippet setting(id: string, name: string, text: string, control: Snippet)}
    <div class="flex min-h-11 items-center justify-between gap-4">
        <div class="flex min-w-0 flex-col gap-1">
            <p id="{id}-name">{name}</p>
            <p id="{id}-text" class="text-sm text-base-content/70">{text}</p>
        </div>
        <div class="flex shrink-0 items-center gap-3">{@render control()}</div>
    </div>
{/snippet}

{#snippet save_mode_control()}
    <input
        type="checkbox"
        class={['toggle', save_mode === null && 'invisible']}
        checked={save_mode === AUTOMATIC}
        aria-labelledby="save-mode-name"
        aria-describedby="save-mode-text"
        onchange={save_mode_toggle}
    />
{/snippet}

{#snippet shortcut_control()}
    <kbd class={['kbd h-8 px-3 text-sm', shortcut === null && 'invisible']}>{shortcut ?? 'None'}</kbd>
    <button
        type="button"
        class="btn-row bg-base-200 px-4"
        aria-label="Change the shortcut…"
        onclick={() => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })}
    >
        Change…
    </button>
{/snippet}

<div class="flex h-full flex-col gap-6 p-6">
    <h1 class="text-xl font-bold">Settings</h1>

    {#if account}
        <section class="flex min-h-11 items-center gap-3 border-b pb-6" aria-label="Account">
            <Avatar {account} size="size-11" />
            <div class="flex min-w-0 grow flex-col gap-1">
                <p class="truncate" title={account.name}>{account.name}</p>
                <p class="truncate text-sm text-base-content/70" title={account.email}>{account.email}</p>
            </div>
            <button type="button" class="btn-row bg-base-200 px-4" onclick={log_out}>Log out</button>
        </section>
    {/if}

    <section class="flex flex-col gap-6" aria-label="Saving">
        {@render setting(
            'save-mode',
            'Move links without asking',
            'New links go directly to the list that fits.',
            save_mode_control
        )}
        {@render setting('shortcut', 'Shortcut', 'Saves the page to your inbox.', shortcut_control)}
        <ErrorText text={error} />
    </section>
</div>
