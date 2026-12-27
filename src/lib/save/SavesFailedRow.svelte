<!-- The pages that an earlier save could not send. The answer shows in the same row. -->
<script lang="ts">
    import { error_text } from '$lib/api_request';
    import { id_new } from '$lib/background/task';
    import { tasks_send } from '$lib/background/task_send.svelte';
    import ButtonSpinner from '$lib/dialog/ButtonSpinner.svelte';
    import type { Page } from './page';
    import { saves_failed_remove } from './saves_failed';
    import { stored_inbox_change } from './stored_inbox';

    interface Props {
        pages: Page[];
        /** The buttons of the row go away, so the focus needs a new place. */
        ondone: () => void;
    }

    let { pages, ondone }: Props = $props();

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
            const tasks = pages.map((page) => ({ kind: 'page_save' as const, page, link_id: id_new() }));
            const links = (await tasks_send(tasks)).flatMap(({ saved }) => saved?.link ?? []);
            stored_inbox_change(links, true);
            step = 'saved';
            ondone();
        } catch (reason) {
            error = error_text(reason);
            step = 'waiting';
        }
    }

    async function discard() {
        await saves_failed_remove(pages);
        step = 'discarded';
        ondone();
    }
</script>

<div class="flex min-h-12 items-center gap-3 text-sm">
    <i
        class={[
            'fa-solid w-5 shrink-0 text-center',
            step === 'saved' ? 'fa-circle-check text-success' : 'fa-triangle-exclamation text-warning'
        ]}
        aria-hidden="true"
    ></i>
    <p class="min-w-0 grow" role="status" title={pages.map((page) => page.name ?? page.url).join('\n')}>{text}</p>
    <div class={['flex shrink-0 gap-2', (step === 'saved' || step === 'discarded') && 'invisible']}>
        <button type="button" class="btn-row px-4" onclick={discard}>Discard</button>
        <button type="button" class="btn-row bg-base-200 px-5" onclick={save}>
            Save now
            {#if step === 'saving'}<ButtonSpinner />{/if}
        </button>
    </div>
</div>
