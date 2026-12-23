<script lang="ts">
    import { ApiError, LinkService } from '$lib/api/openapi';
    import { client_settings } from '$lib/stores.svelte';
    import { zero_uuid } from '$lib/uuid';
    import { onMount } from 'svelte';

    let show_saved = $state(false);
    let awaiting_single_link_save = $state(false);
    const saved_notification = () => {
        show_saved = true;
        setTimeout(() => {
            show_saved = false;
        }, 1500);
    };
    let tab: chrome.tabs.Tab | null = null;
    const save_set_tab = async () => {
        awaiting_single_link_save = true;
        try {
            await LinkService.linkPost({
                liliId: client_settings.value.target_lili!.id,
                requestBody: [
                    {
                        id: zero_uuid,
                        lili_id: client_settings.value.target_lili!.id,
                        order_in_list: 0,
                        url: tab!.url!,
                        description: '',
                        name: tab!.title!
                    }
                ]
            });
            saved_notification();
            // A new object, so that `ListSelectorComponent` loads the list again.
            client_settings.value = { ...client_settings.value };
        } catch (error: unknown) {
            if (error instanceof ApiError) {
                alert(error.body.detail);
            } else {
                alert('An error occurred while saving the link');
            }
            show_saved = false;
        } finally {
            awaiting_single_link_save = false;
        }
    };

    const save_current_link = () => {
        save_set_tab();
    };
    onMount(() => {
        chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
            tab = tabs[0];
        });
    });
</script>

<button
    class={['btn h-12 w-full', show_saved ? 'bg-success/20 inset-ring inset-ring-success' : 'ghost']}
    onclick={save_current_link}
    disabled={awaiting_single_link_save || show_saved}
>
    {#if show_saved}
        <i class="w-8 p-1 fas fa-check-circle"></i>
        <span> Saved!</span>
    {:else}
        <i class="w-8 p-1 text-[#08FAF5] fas fa-bookmark"></i>
        <span>
            Save
            {client_settings.value.target_lili?.name ? `to ${client_settings.value.target_lili.name}` : 'URL'}
        </span>
    {/if}
</button>
