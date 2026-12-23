<script lang="ts">
    import {
        account_info_store,
        auth_status,
        AuthStatus,
        current_lili,
        pinned_extension_page,
        user_lilis
    } from '$lib/stores.svelte';
    import NewLinkLinkModal from '$lib/components/modals/NewLinkLinkModal.svelte';
    import { WEBSITE_URL } from '$lib/constants';

    const picture_url = $derived(account_info_store.value?.profile_picture_url);

    const get_initials = (name: string): string => {
        const words = name.split(' ');
        if (words.length == 1) {
            return words[0].substring(0, 2);
        } else {
            return words[0].substring(0, 1) + words[1].substring(0, 1);
        }
    };
    let show_new_linklink = $state(false);
    const logout = () => {
        pinned_extension_page.value = null;
        auth_status.value = AuthStatus.logged_out;
        current_lili.value = null;
        user_lilis.value = [];

        chrome.tabs.create({ url: `${WEBSITE_URL}/logout` });
    };
</script>

<NewLinkLinkModal bind:show={show_new_linklink} />

<div class="flex h-full w-full items-center justify-between gap-2 px-2">
    <button
        class="btn h-10 w-36 gap-3 text-sm ringed hover:inset-ring-primary"
        onclick={() => (show_new_linklink = true)}
    >
        <i class="fas fa-square-plus"></i>
        <span>New LinkLink</span>
    </button>
    <div class="flex items-center gap-2">
        <button class="btn h-10 gap-1 text-sm ringed hover:inset-ring-primary" onclick={logout}>
            <i class="fas fa-right-from-bracket"></i>
            Sign Out
        </button>
        <div class={['avatar cursor-pointer', !picture_url && 'avatar-placeholder']}>
            <div
                class="w-11 rounded-full border-4 border-[#5a687d] bg-neutral text-neutral-content hover:border-primary"
            >
                {#if picture_url}
                    <img src={picture_url} alt="" />
                {:else}
                    <span class="text-xs font-bold uppercase">{get_initials(account_info_store.value?.name ?? '')}</span
                    >
                {/if}
            </div>
        </div>
    </div>
</div>
