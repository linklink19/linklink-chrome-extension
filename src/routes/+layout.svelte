<!-- The popup: always 468 x 600 px, with the same header in each view. Only the content below it scrolls. -->
<script lang="ts">
    import '../app.css';
    import { page } from '$app/state';
    import { onMount } from 'svelte';
    import { account_check, account_status } from '$lib/account/account_check.svelte';
    import Avatar from '$lib/account/Avatar.svelte';
    import LoginView from '$lib/account/LoginView.svelte';
    import Logo3 from '$lib/components/logo/logo3.svelte';
    import { WEBSITE_URL } from '$lib/constants';
    import { account_info_store } from '$lib/stores.svelte';
    import type { LayoutProps } from './$types';

    let { children }: LayoutProps = $props();

    const account = $derived(account_info_store.value);
    const path = $derived(page.url.pathname.replace(/\/$|\/index\.html$/, ''));
    const path_back = $derived(path === '/lili' || path === '/lists/new' ? '/lists' : '/');

    onMount(() => {
        // The view that needs the account shows the error.
        account_check().catch(() => {});
    });
</script>

<div class="flex h-[600px] w-[468px] flex-col overflow-hidden text-base-content">
    <header class="flex h-14 shrink-0 items-center justify-between bg-base-300 px-3">
        {#if path === ''}
            <a
                class="flex h-11 items-center rounded-field px-3 hover:bg-neutral"
                href={WEBSITE_URL}
                target="_blank"
                title="Open linklink.ink"
                aria-label="LinkLink, open the website"
            >
                <Logo3 />
            </a>
        {:else}
            <a class="flex h-11 items-center gap-2 rounded-field px-3 hover:bg-neutral" href={path_back}>
                <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
                {path_back === '/' ? 'Save page' : 'Your lists'}
            </a>
        {/if}
        {#if account}
            <nav class="flex items-center gap-1" aria-label="Main">
                <a
                    class={[
                        'flex h-11 items-center gap-2 rounded-field px-3 hover:bg-neutral',
                        path === '/lists' && 'bg-neutral'
                    ]}
                    href="/lists"
                    aria-current={path === '/lists' ? 'page' : undefined}
                >
                    <i class="fa-solid fa-list" aria-hidden="true"></i>
                    Lists
                </a>
                <a
                    class={[
                        'flex size-11 items-center justify-center rounded-field hover:bg-neutral',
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
        {#if account}
            {@render children()}
        {:else if account_status.is_checked}
            <LoginView />
        {:else}
            <div class="appear-late flex h-full items-center justify-center">
                <span class="loading loading-lg loading-spinner" role="status" aria-label="Checking your login"></span>
            </div>
        {/if}
    </main>
</div>
