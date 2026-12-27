<!-- The symbol of `logo_tile.svg` without the tile. The view box ends at the edges of the symbol. -->
<script lang="ts">
    interface Props {
        /** Draws all parts in the color of the text. */
        is_plain?: boolean;
        class?: string;
    }

    let { is_plain = false, class: class_name = '' }: Props = $props();

    const green = $derived(is_plain ? 'currentColor' : '#7ce95d');
    const blue = $derived(is_plain ? 'currentColor' : '#07d2f5');
</script>

<svg xmlns="http://www.w3.org/2000/svg" viewBox="33 33 62 62" class={class_name} aria-hidden="true">
    <g transform="rotate(-45 64 64)" fill="none" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">
        <path stroke={green} d="M56 48.5H49.5a15.5 15.5 0 0 0 0 31H56" />
        <path stroke={green} d="M72 48.5H78.5a15.5 15.5 0 0 1 0 31H72" />
        <path stroke={blue} d="M53.5 64H74.5" />
    </g>
</svg>
