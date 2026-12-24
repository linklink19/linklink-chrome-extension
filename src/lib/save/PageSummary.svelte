<!-- The page that is saved. The height is fixed, so that a long title does not move the buttons. -->
<script lang="ts">
    import { favicon_src } from '$lib/favicon';
    import type { Page } from './page';

    let { page }: { page: Page } = $props();

    // The scheme says nothing to the user. The full address is in the tooltip.
    const address = $derived(page.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''));
</script>

<div class="flex h-18 shrink-0 gap-3">
    <img class="mt-0.5 size-5 shrink-0" src={favicon_src(page.url)} alt="" />
    <div class="flex min-w-0 flex-col gap-1">
        <p class="line-clamp-2 leading-snug wrap-anywhere" title={page.name}>{page.name ?? address}</p>
        <p class="truncate text-sm text-base-content/70" title={page.url}>{address}</p>
    </div>
</div>
