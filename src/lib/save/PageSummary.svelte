<!-- The page that is saved. The height is fixed, so that a long title does not move the buttons. -->
<script lang="ts">
    import Favicon from '$lib/components/Favicon.svelte';
    import type { Page } from './page';

    let { page }: { page: Page } = $props();

    // The scheme says nothing to the user. The full address is in the tooltip.
    const address = $derived(page.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''));
</script>

<div class="flex h-18 shrink-0 gap-3">
    <div class="mt-0.5"><Favicon url={page.url} /></div>
    <div class="flex min-w-0 flex-col gap-1">
        <p class="line-clamp-2 leading-snug wrap-anywhere" title={page.name}>{page.name ?? address}</p>
        <p class="truncate text-sm text-base-content/70" title={page.url}>{address}</p>
    </div>
</div>
