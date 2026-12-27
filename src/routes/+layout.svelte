<!-- The popup: always 560 x 600 px, with the same header in each view. Only the content below it scrolls. -->
<script lang="ts">
    import '../app.css';
    import { browser } from '$app/environment';
    import { goto } from '$app/navigation';
    import { page } from '$app/state';
    import { onMount, untrack } from 'svelte';
    import { account_check, account_status } from '$lib/account/account_check.svelte';
    import Avatar from '$lib/account/Avatar.svelte';
    import LoginView from '$lib/account/LoginView.svelte';
    import LogoSymbol from '$lib/components/logo/logo_symbol.svelte';
    import { WEBSITE_NAME, WEBSITE_URL } from '$lib/constants';
    import { account_info_store, inbox_store, lili_id_open } from '$lib/stores.svelte';
    import type { LayoutProps } from './$types';

    let { data, children }: LayoutProps = $props();

    const account = $derived(account_info_store.value);
    const path = $derived(page.url.pathname.replace(/\/$|\/index\.html$/, ''));
    const inbox = $derived(inbox_store.value);
    const is_inbox_open = $derived(path === '/lili' && page.url.searchParams.get('id') === inbox?.id);
    /** Then the save view shows, also if the list does not load. */
    const REOPEN_MS_MAX = 1000;
    let is_reopening = $state(untrack(() => data.lili_id_reopen !== null));

    // Before the views make their requests, so that these wait for it. The view that needs the account shows the error.
    if (browser) account_check().catch(() => {});

    onMount(() => {
        if (!is_reopening) return;
        goto(`/lili?id=${data.lili_id_reopen}`, { replaceState: true }).finally(() => (is_reopening = false));
        setTimeout(() => (is_reopening = false), REOPEN_MS_MAX);
    });

    function start_again() {
        lili_id_open.value = null;
        location.replace('/index.html');
    }
</script>

<div class="flex h-[600px] w-[560px] flex-col overflow-hidden text-base-content">
    <header class="flex h-14 shrink-0 items-center justify-between bg-base-300 px-2">
        <div class="flex items-center gap-1">
            <a
                class="flex size-10 items-center justify-center rounded-field hover:bg-neutral"
                href={WEBSITE_URL}
                target="_blank"
                title="Open {WEBSITE_NAME}"
                aria-label="LinkLink, open {WEBSITE_NAME}"
            >
                <LogoSymbol class="size-7" />
            </a>
            {#if path !== '' && account}
                <a class="flex h-10 items-center gap-2 rounded-field px-3 hover:bg-neutral" href="/">
                    <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
                    Back
                </a>
            {/if}
        </div>
        {#if account}
            <nav class="flex items-center gap-1" aria-label="Main">
                {#if data.pages_of_window.length > 1}
                    <a
                        class={[
                            'flex h-10 items-center gap-2 rounded-field px-3 hover:bg-neutral',
                            path === '/tabs' && 'bg-neutral'
                        ]}
                        href="/tabs"
                        aria-current={path === '/tabs' ? 'page' : undefined}
                        title="Save all {data.pages_of_window.length} tabs of this window in one list"
                    >
                        <i class="fa-solid fa-layer-group" aria-hidden="true"></i>
                        Save all tabs
                    </a>
                {/if}
                <a
                    class={[
                        'flex h-10 items-center gap-2 rounded-field px-3 hover:bg-neutral',
                        is_inbox_open && 'bg-neutral',
                        // At the first opening, the API must give the inbox first.
                        inbox === null && 'invisible'
                    ]}
                    href="/lili?id={inbox?.id}"
                    aria-current={is_inbox_open ? 'page' : undefined}
                    aria-label="Inbox, {inbox?.n_links === 1 ? '1 link' : `${inbox?.n_links} links`}"
                >
                    <i class="fa-solid fa-inbox" aria-hidden="true"></i>
                    Inbox
                    <span class="text-sm text-base-content/70">{inbox?.n_links}</span>
                </a>
                <a
                    class={[
                        'flex size-10 items-center justify-center rounded-field hover:bg-neutral',
                        path === '/settings' && 'bg-neutral'
                    ]}
                    href="/settings"
                    aria-current={path === '/settings' ? 'page' : undefined}
                    aria-label="Settings and account"
                    title="Settings and account"
                >
                    <Avatar {account} />
                </a>
            </nav>
        {/if}
    </header>
    <main class="min-h-0 grow">
        {#if is_reopening}
            <!-- Empty for a moment, so that the save view does not flash. -->
        {:else if account}
            <svelte:boundary onerror={(error) => console.warn(error)}>
                {@render children()}
                {#snippet failed()}
                    <div class="flex flex-col items-start gap-6 p-6">
                        <h1 class="text-xl font-bold">LinkLink cannot show this</h1>
                        <button type="button" class="btn" onclick={start_again}>Start again</button>
                    </div>
                {/snippet}
            </svelte:boundary>
        {:else if account_status.is_checked}
            <LoginView />
        {:else}
            <div class="appear-late flex h-full items-center justify-center">
                <span class="loading loading-lg loading-spinner" role="status" aria-label="Checking your login"></span>
            </div>
        {/if}
    </main>
</div>
