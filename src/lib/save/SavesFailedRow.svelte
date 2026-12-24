<!-- The pages that an earlier save could not send. The answer shows in the same row. -->
<script lang="ts">
    import type { LiliOutput } from '$lib/api/openapi';
    import { error_text } from '$lib/api_request';
    import ButtonSpinner from '$lib/dialog/ButtonSpinner.svelte';
    import type { Page } from './page';
    import { page_save } from './page_save';
    import { saves_failed_remove } from './saves_failed';

    interface Props {
        pages: Page[];
        inbox_load: () => Promise<LiliOutput>;
        /** The buttons of the row go away, so the focus needs a new place. */
        ondone: () => void;
    }

    let { pages, inbox_load, ondone }: Props = $props();

    let step = $state<'waiting' | 'saving' | 'saved' | 'discarded'>('waiting');
    let error = $state('');

    const links = $derived(pages.length === 1 ? '1 link' : `${pages.length} links`);
    const text = $derived.by(() => {
        if (step === 'saved') return `${links} saved in your inbox`;
        if (step === 'discarded') return `${links} discarded`;
        return error || (pages.length === 1 ? '1 link is not saved yet' : `${links} are not saved yet`);
    });

    async function save() {
        if (step === 'saving') return;
        step = 'saving';
        error = '';
        try {
            for (const page of pages) await page_save(page, inbox_load);
            step = 'saved';
            ondone();
        } catch (reason) {
            error = error_text(reason);
            step = 'waiting';
        }
    }

    async function discard() {
        for (const page of pages) await saves_failed_remove(page);
        step = 'discarded';
        ondone();
    }
</script>

<div class="flex min-h-11 items-center gap-3 pl-3 text-sm">
    <i
        class={[
            'fa-solid w-5 shrink-0 text-center',
            step === 'saved' ? 'fa-circle-check text-success' : 'fa-triangle-exclamation text-warning'
        ]}
        aria-hidden="true"
    ></i>
    <p class="min-w-0 grow" role="status" title={pages.map((page) => page.name ?? page.url).join('\n')}>{text}</p>
    <div class={['flex shrink-0', (step === 'saved' || step === 'discarded') && 'invisible']}>
        <button type="button" class="btn px-4 text-sm btn-ghost" onclick={discard}>Discard</button>
        <button type="button" class="btn px-5 text-sm" onclick={save}>
            Save now
            {#if step === 'saving'}<ButtonSpinner />{/if}
        </button>
    </div>
</div>
