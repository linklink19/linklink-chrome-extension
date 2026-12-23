<script lang="ts">
    import { pinned_lili_ids, user_lilis } from '$lib/stores.svelte';
    import LiliComponent from '$lib/components/LiliComponent.svelte';

    let filter_value = $state('');
    // The server sorts the lists. The pinned ones move to the top and keep that order.
    const show_lilis = $derived(
        user_lilis.value
            .filter((lili) => lili.name.toLowerCase().includes(filter_value.toLowerCase()))
            .sort((lili_a, lili_b) => {
                const is_a_pinned = pinned_lili_ids.value.includes(lili_a.id);
                const is_b_pinned = pinned_lili_ids.value.includes(lili_b.id);
                return Number(is_b_pinned) - Number(is_a_pinned);
            })
    );
</script>

<div class="relative h-[40px] w-full px-4">
    <!-- The popup opens because of a click of the user, and the filter is its first field. -->
    <!-- svelte-ignore a11y_autofocus -->
    <input placeholder="Filter LinkLinks..." class="input" bind:value={filter_value} autofocus />
    <button
        onclick={() => (filter_value = '')}
        title="Clear the filter"
        class={[
            'fas fa-circle-xmark absolute top-1.5 right-0 text-lg hover:scale-110 hover:text-red-300',
            filter_value === '' && 'hidden'
        ]}
    ></button>
</div>

<div class="flex max-h-[440px] w-full max-w-full flex-col gap-2 overflow-x-clip overflow-y-scroll pr-2 pl-4">
    <!--    Note: always scrolling because of layout shift otherwise-->
    {#if show_lilis.length === 0}
        <div class="flex h-14 w-full items-center justify-center rounded border border-gray-500">
            <span class="text-lg text-white">No LinkLinks found</span>
        </div>
    {/if}
    {#each show_lilis as lili (lili.id)}
        <LiliComponent {lili} />
    {/each}
</div>
