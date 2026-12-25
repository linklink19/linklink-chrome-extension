<!-- The page that is saved, with its button. The height is fixed, so that nothing below it moves. -->
<script lang="ts">
    import type { Snippet } from 'svelte';
    import Favicon from '$lib/components/Favicon.svelte';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import type { Page } from './page';

    interface Props {
        page: Page;
        /** Takes the place of the address. */
        error?: string;
        action?: Snippet;
    }

    let { page, error = '', action }: Props = $props();

    // The scheme says nothing to the user. The full address is in the tooltip.
    const address = $derived(page.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''));
</script>

<div class="flex h-18 shrink-0 items-center gap-3">
    <Favicon url={page.url} />
    <!--
        The letters go from the top edge of the button (40 px) to its bottom edge: from the top of the capital letters of
        the title to the baseline of the address. From the top, so that an error with two lines does not move the title.
    -->
    <div class="flex min-w-0 grow flex-col gap-1.5 self-start pt-2.5 pr-3">
        <p class="truncate" title={page.name}>
            {page.name ?? (address || 'Unknown website')}
        </p>
        {#if error}
            <ErrorText text={error} />
        {:else}
            <p class="truncate text-sm text-base-content/70" title={page.url}>{address}</p>
        {/if}
    </div>
    {@render action?.()}
</div>
