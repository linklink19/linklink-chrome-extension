<script lang="ts">
    import { tick } from 'svelte';
    import { type Link, LinkService } from '$lib/api/openapi';
    import { error_text, with_time_limit } from '$lib/api_request';
    import ButtonSpinner from '$lib/dialog/ButtonSpinner.svelte';
    import ConfirmDialog from '$lib/dialog/ConfirmDialog.svelte';
    import ErrorText from '$lib/dialog/ErrorText.svelte';
    import { favicon_src } from '$lib/favicon';

    interface Props {
        link: Link;
        can_edit: boolean;
        onsave: (link: Link) => void;
        ondelete: () => void;
    }

    let { link, can_edit, onsave, ondelete }: Props = $props();

    const COPIED_MS = 1500;

    let draft = $state<Link | null>(null);
    let error = $state('');
    let is_saving = $state(false);
    let is_deleting = $state(false);
    let is_copied = $state(false);
    let name_input = $state<HTMLInputElement>();
    let edit_button = $state<HTMLButtonElement>();

    const text = $derived(link.name || (link.url ?? ''));

    async function edit() {
        draft = $state.snapshot(link);
        error = '';
        await tick();
        name_input?.select();
        name_input?.form?.scrollIntoView({ block: 'start' });
    }

    async function edit_close() {
        draft = null;
        await tick();
        edit_button?.focus();
    }

    async function save(event: SubmitEvent) {
        event.preventDefault();
        if (draft === null || is_saving) return;
        const url = draft.url?.trim() ?? '';
        if (url === '') {
            error = 'Enter the address of the link.';
            return;
        }
        is_saving = true;
        error = '';
        try {
            const changed = { ...draft, url, name: draft.name.trim() };
            await with_time_limit(LinkService.linkPut({ requestBody: changed }));
            onsave(changed);
            await edit_close();
        } catch (reason) {
            error = error_text(reason);
        } finally {
            is_saving = false;
        }
    }

    async function remove() {
        await with_time_limit(LinkService.linkDelete({ requestBody: [link.id] }));
        ondelete();
    }

    async function copy() {
        await navigator.clipboard.writeText(link.url ?? '');
        is_copied = true;
        setTimeout(() => (is_copied = false), COPIED_MS);
    }

    // Without `preventDefault`, Chrome closes the popup.
    function on_escape(event: KeyboardEvent) {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        edit_close();
    }
</script>

{#if draft}
    <form class="mx-3 flex flex-col gap-2 rounded-box bg-base-200 px-4 py-3" novalidate onsubmit={save}>
        <label class="flex flex-col gap-1 text-sm">
            Title
            <input
                class="input bg-base-100"
                type="text"
                bind:value={draft.name}
                bind:this={name_input}
                onkeydown={on_escape}
            />
        </label>
        <label class="flex flex-col gap-1 text-sm">
            Address
            <input
                class="input bg-base-100"
                type="text"
                inputmode="url"
                bind:value={draft.url}
                aria-invalid={error !== ''}
                aria-describedby="error-{link.id}"
                onkeydown={on_escape}
            />
        </label>
        <label class="flex flex-col gap-1 text-sm">
            Description
            <textarea class="textarea bg-base-100" rows="2" bind:value={draft.description} onkeydown={on_escape}
            ></textarea>
        </label>
        <ErrorText id="error-{link.id}" text={error} />
        <div class="flex justify-end gap-2">
            <button type="button" class="btn btn-ghost" onclick={edit_close}>Cancel</button>
            <button type="submit" class="btn btn-main">
                Save
                {#if is_saving}<ButtonSpinner />{/if}
            </button>
        </div>
    </form>
{:else}
    <!-- The buttons keep their space, so that nothing moves on hover. -->
    <div class="group flex min-h-11 items-center rounded-field hover:bg-base-200">
        <a
            class="flex min-w-0 grow items-center gap-3 rounded-field px-3 py-2"
            href={link.url}
            target="_blank"
            title={link.url}
            data-sveltekit-preload-data="off"
        >
            <img class="size-5 shrink-0" src={favicon_src(link.url)} alt="" />
            <span class="flex min-w-0 flex-col">
                <span class="truncate">{text}</span>
                {#if link.description}
                    <span class="truncate text-sm text-base-content/70" title={link.description}
                        >{link.description}</span
                    >
                {/if}
            </span>
        </a>
        {#if can_edit}
            <button
                type="button"
                class="size-9 shrink-0 rounded-field text-error opacity-0 group-hover:opacity-100 hover:bg-base-300 focus-visible:opacity-100"
                aria-label="Delete {text}"
                title="Delete link"
                onclick={() => (is_deleting = true)}
            >
                <i class="fa-solid fa-trash" aria-hidden="true"></i>
            </button>
            <button
                bind:this={edit_button}
                type="button"
                class="size-9 shrink-0 rounded-field opacity-0 group-hover:opacity-100 hover:bg-base-300 focus-visible:opacity-100"
                aria-label="Edit {text}"
                title="Edit link"
                onclick={edit}
            >
                <i class="fa-solid fa-pen" aria-hidden="true"></i>
            </button>
        {/if}
        <button
            type="button"
            class="size-9 shrink-0 rounded-field hover:bg-base-300"
            aria-label="Copy the address of {text}"
            title={is_copied ? 'Copied' : 'Copy address'}
            onclick={copy}
        >
            <i class={['fa-solid', is_copied ? 'fa-check text-success' : 'fa-clone']} aria-hidden="true"></i>
        </button>
        <span class="sr-only" role="status">{is_copied ? 'Copied' : ''}</span>
    </div>
    {#if can_edit}
        <ConfirmDialog
            bind:is_open={is_deleting}
            title="Delete the link “{text}”?"
            text="You cannot undo this."
            action="Delete link"
            onconfirm={remove}
        />
    {/if}
{/if}
