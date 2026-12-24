<script lang="ts">
    import { onMount } from 'svelte';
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

<div class="flex h-full flex-col gap-8 p-6">
    <h1 class="text-xl font-bold">Settings</h1>

    <section class="flex flex-col gap-2">
        <label class="flex min-h-11 items-center justify-between gap-4">
            Move links without asking
            <input
                type="checkbox"
                class={['toggle', save_mode === null && 'invisible']}
                checked={save_mode === AUTOMATIC}
                aria-describedby="save-mode-hint"
                onchange={save_mode_toggle}
            />
        </label>
        <div class="min-h-18" id="save-mode-hint">
            {#if error}
                <ErrorText text={error} />
            {:else}
                <p class="text-sm leading-relaxed text-base-content/70">
                    On: a link goes directly to the list that fits, and you can undo it. Off: LinkLink asks you first. A
                    new list always needs your OK.
                </p>
            {/if}
        </div>
    </section>

    <section class="flex flex-col gap-2">
        <div class="flex min-h-11 items-center justify-between gap-4">
            <p>Shortcut to save a page</p>
            <kbd class="kbd">{shortcut ?? ''}</kbd>
        </div>
        <button
            type="button"
            class="btn self-start"
            onclick={() => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })}
        >
            Change shortcut…
        </button>
    </section>

    {#if account}
        <section class="mt-auto flex items-center gap-3 border-t pt-6">
            <Avatar {account} />
            <div class="flex min-w-0 grow flex-col">
                <p class="truncate">{account.name}</p>
                <p class="truncate text-sm text-base-content/70" title={account.email}>{account.email}</p>
            </div>
            <button type="button" class="btn shrink-0" onclick={log_out}>Log out</button>
        </section>
    {/if}
</div>
