<!-- The icon of a site from the icon cache of the API. The size is fixed, so nothing moves when it loads or fails. -->
<script lang="ts">
    import { API_URL } from '$lib/constants';
    import { page_can_be_saved } from '$lib/save/page';

    let { url }: { url: string | null } = $props();

    const ICON_LINKLINK = '/favicon.svg';
    /** Google, where the API gets the icons, still has the old logo. */
    const HOST_LINKLINK = /(^|\.)linklink\.ink$/;

    // The API gets only the host name, not the full address.
    const src = $derived.by(() => {
        const guard_no_site = url === null || !page_can_be_saved({ url, name: null }) || !URL.canParse(url);
        if (guard_no_site) return ICON_LINKLINK;
        const { hostname } = new URL(url);
        return HOST_LINKLINK.test(hostname) ? ICON_LINKLINK : `${API_URL}/favicon/${hostname}.png`;
    });

    // The API has no icon for some hosts, for example IP addresses and `localhost`. A new `src` gets a new try.
    let src_failed = $state('');
</script>

<img
    class="size-5 shrink-0 object-contain"
    src={src === src_failed ? ICON_LINKLINK : src}
    alt=""
    onerror={() => (src_failed = src)}
/>
