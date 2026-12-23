<script lang="ts">
    import { page } from '$app/state';
    import { WEBSITE_URL } from '$lib/constants';
    import Logo3 from '$lib/components/logo/logo3.svelte';
    import { pinned_extension_page } from '$lib/stores.svelte';
</script>

<div class="flex items-center justify-between px-6 pt-4 align-middle">
    <a
        class={[
            'flex min-w-20 flex-nowrap items-center justify-center gap-2 rounded py-2 align-middle text-sm',
            'inset-ring inset-ring-error hover:bg-error/20',
            ['/index.html', '/'].includes(page.url.pathname) && 'invisible'
        ]}
        href="/"
        onclick={() => (pinned_extension_page.value = null)}
    >
        <i class="fas fa-caret-left"></i>
        <span>Back</span>
    </a>
    <button
        class="relative flex h-10 w-full items-center justify-center justify-items-center align-middle transition duration-300 ease-in-out hover:scale-110"
        onclick={() => chrome.tabs.create({ url: WEBSITE_URL })}
        title="Open linklink.ink"
    >
        <Logo3 />
    </button>
    <div class="min-w-20"></div>
</div>
