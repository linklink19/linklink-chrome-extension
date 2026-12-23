<script lang="ts">
    import { type Link, LinkService } from '$lib/api/openapi';
    import { tick } from 'svelte';
    import { catchEnter } from './catch_enter_directive';

    interface Props {
        link: Link;
        can_edit: boolean;
        ondelete: () => void;
    }

    let { link = $bindable(), can_edit, ondelete }: Props = $props();

    let hovering = $state(false);
    let link_edit_mode = $state(false);
    let link_before_edit: Link | null = null;
    let name_input = $state<HTMLInputElement>();
    const favicon_url = $derived(link.url ? link.url : 'https://blank.page/');
    const favicon_src = $derived(`https://www.google.com/s2/favicons?domain=${favicon_url}`);

    const enter_edit_mode = async () => {
        link_before_edit = $state.snapshot(link);
        link_edit_mode = true;
        await tick();
        name_input?.focus();
        name_input?.select();
    };

    const submit_changes = async () => {
        if (!link_edit_mode) {
            return;
        }
        if (!link.url) {
            return;
        }
        await save_changes();
    };

    const save_changes = async () => {
        // TODO: make this faster.
        await LinkService.linkPut({ requestBody: link });
        link_edit_mode = false;
        hovering = false;
    };
    const discard_changes = () => {
        if (link_before_edit) link = link_before_edit;
        link_edit_mode = false;
    };

    let showing_copy_tick = $state(false);
    const copy_url = async () => {
        await navigator.clipboard.writeText(link.url ?? '');
        showing_copy_tick = true;
        setTimeout(() => {
            showing_copy_tick = false;
        }, 1000);
    };

    const delete_link = async () => {
        if (!confirm('Are you sure you want to delete this link?')) return;
        try {
            await LinkService.linkDelete({ requestBody: [link.id] });
        } catch {
            alert('Error deleting link');
            return;
        }
        ondelete();
    };
</script>

<!-- Main -->
<div
    class={[
        'grid w-full rounded border border-gray-500 text-xl shadow-lg',
        link.id.startsWith('unconfirmed') && 'opacity-60',
        hovering && !link_edit_mode && 'bg-neutral/20'
    ]}
    onmouseenter={() => (hovering = true)}
    onmouseleave={() => (hovering = false)}
    role="group"
>
    <div class="relative m-0 flex w-full min-w-0 items-center justify-between whitespace-nowrap gap-0.5">
        <div class="w-full flex-col">
            <div class="flex h-12 w-full items-center">
                <a
                    href={link.url}
                    target="_blank"
                    class={[
                        'm-0 flex h-full w-full min-w-0 select-text items-center justify-between gap-2 overflow-hidden truncate whitespace-nowrap p-2 pr-0',
                        can_edit && hovering && !link_edit_mode ? 'fade-right-wide' : 'fade-right'
                    ]}
                    style="color: #f0f0f0; text-decoration: none;"
                    data-sveltekit-preload-data="off"
                >
                    <!-- favicon -->
                    <img class="h-5 w-5 select-none justify-self-start icon" src={favicon_src} alt="favicon" />
                    <!-- title -->
                    <div
                        title={link.url}
                        class={[
                            'text-2xl',
                            hovering && 'text-[#d8e6fd]',
                            hovering && link.name.length !== 0 && 'underline',
                            link.name.length !== 0 ? 'select-none' : 'select-all'
                        ]}
                    >
                        {link.name.length !== 0 ? link.name : link.url}
                    </div>
                    <!-- link -->
                    <div class="grow overflow-hidden" title={link.url}>
                        <i
                            class={[
                                'w-full select-all overflow-hidden text-ellipsis text-sm text-[#d8e6fd]',
                                hovering ? 'underline opacity-70' : 'opacity-50',
                                link.name.length === 0 && 'hidden'
                            ]}
                        >
                            {link.url}
                        </i>
                    </div>
                </a>
                <div class="flex items-center justify-center gap-2" class:hidden={!link_edit_mode}>
                    <button
                        onclick={discard_changes}
                        type="button"
                        class="btn h-10 self-center rounded-lg ringed hover:bg-warning/20"
                    >
                        Cancel
                    </button>
                    <button
                        onclick={save_changes}
                        type="button"
                        class="btn h-10 rounded-lg bg-success/20 hover:bg-transparent hover:inset-ring hover:inset-ring-success"
                    >
                        Save
                    </button>
                </div>
            </div>
        </div>
        <!-- Buttons - invisible if LINK row is being edited. -->
        <div class="absolute top-1/2 right-0 z-10 flex h-full -translate-y-1/2 transform" class:hidden={link_edit_mode}>
            <div class="h-full w-full">
                <div class="flex h-full gap-3 rounded-r pr-4">
                    {#if can_edit}
                        <button
                            class={[
                                'fa-solid fa-trash pl-2 text-[#cb6b88] hover:text-primary',
                                !hovering && 'invisible'
                            ]}
                            onclick={delete_link}
                            title="Delete link"
                        ></button>
                        <button
                            class={['fa-solid fa-edit hover:text-primary', !hovering && 'invisible']}
                            onclick={enter_edit_mode}
                            title="Edit link"
                        ></button>
                    {/if}
                    <button
                        class={[
                            'fa-solid',
                            showing_copy_tick ? 'fa-check text-success' : 'fa-clone hover:text-primary'
                        ]}
                        onclick={copy_url}
                        title="Copy link"
                    ></button>
                </div>
            </div>
        </div>
    </div>
    <!-- edit mode -->
    {#if link_edit_mode}
        <div class="flex w-full flex-col gap-2 p-2">
            <div class="flex items-center gap-1">
                <input
                    class="input mr-0.5 h-10 rounded-lg"
                    title="link text"
                    type="text"
                    placeholder="Title..."
                    bind:value={link.name}
                    bind:this={name_input}
                    use:catchEnter
                    onsubmit={submit_changes}
                />
            </div>
            <input
                class="input rounded-lg"
                title="link text"
                type="text"
                placeholder="Your link..."
                bind:value={link.url}
                use:catchEnter
                onsubmit={submit_changes}
            />
            <!-- Editing description -->
            <div class="w-full">
                <textarea
                    class="textarea rounded"
                    bind:value={link.description}
                    placeholder="Description..."
                    use:catchEnter
                    onsubmit={submit_changes}></textarea>
            </div>
        </div>
    {:else if link.description}
        <!-- Normal description -->
        <a
            href={link.url}
            target="_blank"
            style="color: #f0f0f0; text-decoration: none;"
            data-sveltekit-preload-data="off"
            class="mr-5 ml-5 cursor-pointer select-none pb-2 text-sm font-light tracking-wider sm:mr-12 sm:ml-12 sm:text-justify sm:text-base"
            >{link.description}</a
        >
    {/if}
</div>
