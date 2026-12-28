/** The app calls this when it knows if the extension is on. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- `ViewController.swift` calls it.
function show(is_on) {
    document.body.className = is_on ? 'state-on' : 'state-off';
}

document.querySelector('button').addEventListener('click', () => {
    window.webkit.messageHandlers.controller.postMessage('settings_open');
});
