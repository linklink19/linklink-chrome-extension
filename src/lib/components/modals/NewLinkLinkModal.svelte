<script lang="ts">
    import { LiliService, type Link } from '$lib/api/openapi';
    import { zero_uuid } from '$lib/uuid';
    import { refresh_user_lilis } from '$lib/api_helpers';
    import { catchEnter } from '$lib/components/catch_enter_directive';
    import Modal from '$lib/components/modals/Modal.svelte';
    import { WEBSITE_URL } from '$lib/constants';

    interface Props {
        show: boolean;
    }

    let { show = $bindable() }: Props = $props();

    let linklink_title = $state('New LinkLink');
    let creating = $state(false);
    let add_all_tabs = $state(false);
    let title_input_element = $state<HTMLInputElement>();

    const create_linklink = async () => {
        if (creating) {
            return;
        }
        creating = true;

        let links: Link[] = [];
        if (add_all_tabs) {
            const tabs = await chrome.tabs.query({ currentWindow: true });
            links = tabs.map((tab, index) => {
                return {
                    id: zero_uuid,
                    lili_id: zero_uuid,
                    order_in_list: index,
                    url: tab.url ?? '',
                    name: tab.title ?? '',
                    description: ''
                };
            });
        }
        try {
            const response = await LiliService.liliPost({
                requestBody: {
                    id: zero_uuid,
                    name: linklink_title,
                    description: '',
                    links: links,
                    public_access: false,
                    unlisted: false
                }
            });
            await refresh_user_lilis();
            chrome.tabs.create({ url: `${WEBSITE_URL}/lili/${response.id}` });
        } catch {
            alert('Error creating LinkLink');
        } finally {
            creating = false;
            show = false;
        }
    };

    $effect(() => {
        if (!show) return;
        // The browser cannot focus the field before the dialog is visible.
        const timer = setTimeout(() => {
            title_input_element?.focus();
            title_input_element?.select();
        }, 50);
        return () => clearTimeout(timer);
    });
</script>

<Modal bind:showModal={show}>
    {#snippet header()}
        <p>Create Linklink</p>
    {/snippet}
    <div class="flex min-w-[400px] flex-1 flex-col gap-4">
        <input
            class="input cursor-pointer rounded-lg"
            placeholder="LinkLink Title..."
            bind:value={linklink_title}
            use:catchEnter
            onsubmit={create_linklink}
            bind:this={title_input_element}
        />
        <label class="flex items-center gap-3 pl-2">
            <input type="checkbox" class="checkbox" bind:checked={add_all_tabs} />
            <span>Add all tabs in current window</span>
        </label>
        <button
            onclick={create_linklink}
            disabled={linklink_title.length === 0}
            class="btn ghost hover:bg-secondary/20"
        >
            Create
        </button>
    </div>
</Modal>
