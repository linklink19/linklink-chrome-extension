<!-- The page that the button saves. The height is fixed, so that nothing below it moves. -->
<script lang="ts">
    import type { Snippet } from 'svelte';
    import Favicon from '$lib/components/Favicon.svelte';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import type { Page } from './page';

    interface Props {
        page: Page;
        /** What the page is for the user. */
        label: string;
        /** Takes the place of the label. */
        error?: string;
        action?: Snippet;
    }

    let { page, label, error = '', action }: Props = $props();

    const name = $derived(page.name ?? (page.url || 'Unknown website'));
</script>

<div class="flex h-12 shrink-0 items-center gap-3">
    <Favicon url={page.url} />
    <div class="flex min-w-0 grow flex-col pr-3">
        {#if error}
            <ErrorText text={error} />
        {:else}
            <p class="text-sm text-base-content/70">{label}</p>
        {/if}
        <p class="truncate" title={name}>{name}</p>
    </div>
    {@render action?.()}
</div>
