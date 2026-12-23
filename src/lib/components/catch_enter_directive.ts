/** Sends a `submit` event to the field when the user presses Enter without Shift. */
export function catchEnter(node: HTMLElement) {
    const previous = document.activeElement;

    function handleKeydown(event: KeyboardEvent) {
        if (event.shiftKey) return;
        if (event.key !== 'Enter') return;
        event.preventDefault();
        node.dispatchEvent(new Event('submit'));
    }
    node.addEventListener('keydown', handleKeydown);

    return {
        destroy() {
            node.removeEventListener('keydown', handleKeydown);
            if (previous instanceof HTMLElement) previous.focus();
        }
    };
}
