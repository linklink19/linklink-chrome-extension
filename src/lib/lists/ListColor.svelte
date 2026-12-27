<!-- The color of a list, as on the cards of the website. -->
<script lang="ts">
    /** Null: the list has no color yet. */
    let { color }: { color: string | null } = $props();
</script>

<span class="squircle block size-4 bg-(--list-color,var(--color-neutral))" style:--list-color={color} aria-hidden="true"
></span>
