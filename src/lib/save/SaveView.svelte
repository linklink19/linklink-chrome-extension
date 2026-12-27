<!-- The first view: the page with its button for the inbox, and all lists. Each place shows its own state. -->
<script lang="ts">
    import { onMount, tick, untrack } from 'svelte';
    import InboxButton from './InboxButton.svelte';
    import type { MoveTarget } from './inbox_api';
    import ListPicker from './ListPicker.svelte';
    import type { Page } from './page';
    import type { PageSaved } from './page_save';
    import { page_saver } from './page_saver.svelte';
    import PageSummary from './PageSummary.svelte';
    import { saves_failed_remove } from './saves_failed';
    import SaveMessage from './SaveMessage.svelte';
    import SavesFailedRow from './SavesFailedRow.svelte';

    interface Props {
        page_current: Page;
        pages_failed: Page[];
        background_save: PageSaved | null;
        has_error: boolean;
    }

    let { page_current, pages_failed, background_save, has_error }: Props = $props();

    // The view shows one page from its start to its end, so later changes of the props do not matter.
    const saver = untrack(() => page_saver(page_current, background_save));
    const { page, can_be_saved, places } = saver;
    const label = $derived(page.url === page_current.url ? 'This tab' : 'Link');
    const pages_failed_others = $derived(pages_failed.filter(({ url }) => url !== page.url));

    /** A focus that the popup sets after a click needs no frame. */
    let is_keyboard = false;
    let error_start = $state(
        untrack(() => {
            if (has_error) return 'Your browser did not answer. Open this window again.';
            // Also true while a save by the shortcut runs.
            return pages_failed.some(({ url }) => url === page.url) ? 'This website is not saved yet.' : '';
        })
    );
    let inbox_button = $state<InboxButton>();
    let picker = $state<ListPicker>();
    let save_message = $state<SaveMessage>();

    const { message, question, is_in_inbox } = $derived(saver);
    const lists_added = $derived(places.all.map(({ list }) => list).filter(({ is_inbox }) => !is_inbox));
    const place_automatic = $derived(places.all.find(({ origin }) => origin === 'automatic') ?? null);
    const copy_hint = $derived.by(() => {
        if (is_in_inbox) return 'It stays in your inbox';
        const lists_count = places.editable.length;
        if (lists_count === 0) return null;
        return lists_count === 1 ? 'It stays in the other list' : 'It stays in the other lists';
    });
    const status = $derived(places.all.map(({ list }) => (list.is_inbox ? 'your inbox' : list.name)).join(' and '));
    /** A question can come after the message of a different action, and it stays until the user answers. */
    const is_question = $derived(question !== null && (message === null || message.kind === 'inbox'));
    const hint = $derived.by(() => {
        if (is_question) return `Suggested: ${question?.list_name}`;
        if (message?.kind === 'automatic') return 'Suggested by LinkLink';
        if (message?.kind !== 'inbox') return '';
        return saver.is_sorting ? 'Looking for a list…' : 'No matching list found';
    });
    const buttons = $derived.by(() => {
        if (message?.kind === 'automatic' && place_automatic) {
            const { id, name } = place_automatic.list;
            return [
                { text: 'Move to inbox', onclick: () => act(() => saver.inbox_add()) },
                { text: 'Remove', label: `Remove from ${name}`, onclick: () => act(() => saver.place_remove(id)) }
            ];
        }
        return message?.undo ? [{ text: 'Undo', onclick: () => act(() => message.undo?.()) }] : [];
    });

    onMount(() => {
        if (is_in_inbox || lists_added.length > 0) focus_next();
        else if (can_be_saved) inbox_button?.focus_quietly();
        else picker?.focus();
    });

    async function load() {
        await saver.load();
        if (!is_in_inbox) return;
        error_start = '';
        await saves_failed_remove([page]);
    }

    // Enter must not remove the link that it saved, and a question gets the focus so that Enter accepts it.
    $effect(() => {
        if (is_question || is_in_inbox) untrack(focus_next);
    });

    /** Moves the focus only if the user is not at a different place already. */
    async function focus_next() {
        const is_free =
            inbox_button?.has_focus() ||
            picker?.is_field_free() ||
            [document.body, null].includes(document.activeElement as HTMLElement);
        await tick();
        if (!is_free && document.activeElement !== document.body) return;
        if (is_question) save_message?.focus(!is_keyboard);
        else picker?.focus();
    }

    /** The button of an action can go away after a click, so the focus needs a new place. */
    async function act(action: () => unknown) {
        error_start = '';
        action();
        await tick();
        if (document.activeElement === document.body) focus_next();
    }

    function pin_error_show(text: string) {
        // The message has one place. "Undo" does not belong to a pin.
        if (text) saver.message_end();
        saver.error = text;
    }

    function question_accept() {
        if (question === null) return;
        const { lili_id, list_name } = question;
        const target: MoveTarget = lili_id === null ? { list_name } : { lili_id };
        act(() => saver.list_add(target));
    }
</script>

<svelte:window onkeydowncapture={() => (is_keyboard = true)} onpointerdowncapture={() => (is_keyboard = false)} />

<div class="flex h-full flex-col gap-2 px-6 pt-4 pb-4">
    <h1 class="sr-only">Save this website</h1>
    <PageSummary {page} {label} error={error_start}>
        {#snippet action()}
            {#if can_be_saved}
                <InboxButton
                    bind:this={inbox_button}
                    {is_in_inbox}
                    is_in_list={saver.place_popup !== null}
                    onadd={() => act(() => saver.inbox_add())}
                    onremove={() => act(() => saver.place_remove(places.inbox!.list.id))}
                />
            {/if}
        {/snippet}
    </PageSummary>
    <p class="sr-only" role="status">
        {status ? `The link is in ${status}` : places.version > 0 ? 'The website is not saved any more' : ''}
    </p>
    {#if !can_be_saved && page.url !== ''}
        <p class="shrink-0 pb-2 text-sm text-base-content/70">
            This tab belongs to your browser or your computer, so a link to it is not useful.
        </p>
    {/if}
    {#if pages_failed_others.length > 0}
        <SavesFailedRow pages={pages_failed_others} ondone={() => act(() => {})} />
    {/if}

    <ListPicker
        bind:this={picker}
        can_add={can_be_saved}
        is_move={places.source !== null && !is_in_inbox}
        {lists_added}
        onload={load}
        onselect={(target) => act(() => saver.list_add(target))}
        onremove={(list_id) => act(() => saver.place_remove(list_id))}
        oncopy={(target) => act(() => saver.list_copy(target))}
        {copy_hint}
        onlistmake={(name) => act(() => saver.list_empty_make(name))}
        onpinerror={pin_error_show}
    >
        {#snippet message()}
            {#if saver.message || saver.error || question}
                <!-- A new action starts the time again, and also the end of the wait. -->
                {#key saver.message}
                    <SaveMessage
                        bind:this={save_message}
                        text={saver.message?.text ?? 'In your inbox'}
                        {hint}
                        error={saver.error}
                        answers={is_question && question
                            ? [
                                  { text: 'OK', label: `OK, add to ${question.list_name}`, onclick: question_accept },
                                  {
                                      text: 'No',
                                      label: `No, not ${question.list_name}`,
                                      onclick: () => act(() => saver.suggestion_refuse())
                                  }
                              ]
                            : []}
                        {buttons}
                        is_waiting={saver.message?.kind === 'inbox' && saver.is_sorting}
                        onend={() => saver.message_end()}
                    />
                {/key}
            {/if}
        {/snippet}
    </ListPicker>
</div>
