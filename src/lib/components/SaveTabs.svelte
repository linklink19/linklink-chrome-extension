<script lang="ts">
    import { LiliService } from '$lib/api/openapi';
    import { WEBSITE_URL } from '$lib/constants';
    import { client_settings, client_status } from '$lib/stores.svelte';
    import { zero_uuid } from '$lib/uuid';
    import { tick } from 'svelte';

    const NAME_DEFAULT = 'My New LinkLink';

    let linklink_name = $state(NAME_DEFAULT);
    let input_box = $state<HTMLInputElement>();
    let awaiting_tabs_save = $state(false);

    const set_saving_all_tabs = (saving_all_tabs: boolean) => {
        client_status.value = { ...client_status.value, saving_all_tabs };
    };

    const start = async () => {
        set_saving_all_tabs(true);
        await tick();
        input_box?.focus();
        input_box?.select();
    };

    const reset = () => {
        linklink_name = NAME_DEFAULT;
        set_saving_all_tabs(false);
    };

    const save_all_tabs = async () => {
        const name = linklink_name;
        reset();
        awaiting_tabs_save = true;
        try {
            const tabs = await chrome.tabs.query({ currentWindow: true });
            const new_lili = await LiliService.liliPost({
                requestBody: {
                    id: zero_uuid,
                    name,
                    description: '',
                    links: tabs.map((tab, index) => {
                        return {
                            id: zero_uuid,
                            lili_id: zero_uuid,
                            order_in_list: index,
                            name: tab.title ?? '',
                            url: tab.url ?? '',
                            description: ''
                        };
                    }),
                    public_access: false,
                    unlisted: false
                }
            });
            client_settings.value = {
                ...client_settings.value,
                target_lili: { id: new_lili.id, name: new_lili.name }
            };
            await chrome.tabs.create({ url: `${WEBSITE_URL}/lili/${new_lili.id}` });
        } catch {
            console.log('error saving tabs');
        } finally {
            awaiting_tabs_save = false;
        }
    };
</script>

{#if client_status.value.saving_all_tabs}
    <div class="flex items-center gap-2">
        <button class="fas fa-x h-8 w-8 text-sm text-error hover:scale-125" onclick={reset} title="Cancel"></button>
        <input
            type="text"
            class="input"
            placeholder="LinkLink Name"
            bind:value={linklink_name}
            bind:this={input_box}
            onfocus={() => input_box?.select()}
            disabled={awaiting_tabs_save}
            onkeydown={(event) => {
                if (event.key === 'Enter') save_all_tabs();
            }}
        />
        <button class="btn h-12 w-12 ghost" disabled={awaiting_tabs_save} onclick={save_all_tabs} title="Save all tabs">
            <i class="fas fa-window-restore w-8 p-1"></i>
        </button>
    </div>
{:else}
    <button class="btn h-12 w-full ghost" onclick={start}>
        <i class="fas fa-window-restore w-8 p-1"></i>
        <span> Save All Tabs</span>
    </button>
{/if}
