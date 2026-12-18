// Intentional full override of the pinned theme static/js/copyCodeToClipboard.js
// at revision 606f4b28aef052e8a716fe947c0166913731e339. The theme's control is a
// div with role="button" that only listens for clicks, so the keyboard cannot
// reach it, and it reports a failed copy as "Copied!". Here each code block gets
// a native button (Tab, Enter and Space work), the icon is a child span that
// keeps the theme's masked .copy-code styles (a masked button would mask its own
// focus ring away), and success and failure are named and announced separately.
// Avoid template literals: the release asset graph treats them as dynamic
// loader sites (scripts/pipeline/asset_graph.py).
(() => {
    const text = (id, fallback) => document.getElementById(id)?.textContent.trim() || fallback;
    const initText = text('copy-init', 'Copy code to clipboard');
    const copiedText = text('copy-success', 'Copied!');
    const errorText = text('copy-error', 'Could not copy code');
    const resetDelay = 2500;

    const status = document.createElement('p');
    status.className = 'visually-hidden';
    status.setAttribute('role', 'status');
    // One status serves every block, so a newer result cancels a pending
    // announcement and its clearing; each button resets only its own icon.
    let announceTimer;
    let clearTimer;

    const getNonTableCode = (block) => [...block.querySelectorAll('code')]
        .map((code) => {
            const clone = code.cloneNode(true);
            clone.querySelectorAll('.giallo-ln').forEach((el) => el.remove());
            return clone.textContent;
        })
        .join('');

    // Older line-numbered markup puts each line in a table row, with or
    // without its newline; one row is one line.
    const getTableCode = (block) => [...block.querySelectorAll('tr')]
        .map((row) => (row.querySelector('td:last-child')?.textContent ?? '').replace(/\r?\n$/, ''))
        .join('\n');

    const setState = (button, state, label) => {
        const icon = button.firstElementChild;
        icon.classList.remove('checked', 'error');
        if (state) icon.classList.add(state);
        button.setAttribute('aria-label', label);
        button.title = label;
    };

    const copy = async (button, block) => {
        // Writes can settle out of order; only the latest activation reports.
        const run = (button.copyRun || 0) + 1;
        button.copyRun = run;
        const code = block.querySelector('table') ? getTableCode(block) : getNonTableCode(block);
        let ok = true;
        try {
            await navigator.clipboard.writeText(code);
        } catch (error) {
            ok = false;
        }
        if (button.copyRun !== run) return;
        window.clearTimeout(button.copyResetTimer);
        const label = ok ? copiedText : errorText;
        setState(button, ok ? 'checked' : 'error', label);
        // Clearing first makes a repeated message announce again.
        status.textContent = '';
        window.clearTimeout(announceTimer);
        window.clearTimeout(clearTimer);
        announceTimer = window.setTimeout(() => { status.textContent = label; }, 50);
        clearTimer = window.setTimeout(() => { status.textContent = ''; }, resetDelay);
        button.copyResetTimer = window.setTimeout(() => setState(button, '', initText), resetDelay);
    };

    const blocks = document.querySelectorAll('pre:not(.mermaid)');
    if (!blocks.length) return;
    document.body.append(status);
    blocks.forEach((block) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'copy-code-button';
        const icon = document.createElement('span');
        icon.className = 'copy-code';
        icon.setAttribute('aria-hidden', 'true');
        button.append(icon);
        setState(button, '', initText);
        button.addEventListener('click', () => copy(button, block));
        block.prepend(button);
    });

    // A long line scrolls inside its block's code element. Chromium and Firefox
    // let the keyboard reach such a scroller, but WebKit does not, so a block
    // takes a tab stop of its own for as long as it overflows.
    const scrollers = [...blocks].map((block) => block.querySelector('code')).filter(Boolean);
    const syncTabStop = (code) => {
        if (code.scrollWidth > code.clientWidth) code.setAttribute('tabindex', '0');
        else code.removeAttribute('tabindex');
    };
    scrollers.forEach(syncTabStop);
    // A web font can widen the lines without resizing the box.
    document.fonts?.ready.then(() => scrollers.forEach(syncTabStop));
    if (window.ResizeObserver) {
        const observer = new ResizeObserver((entries) => entries.forEach((entry) => syncTabStop(entry.target)));
        scrollers.forEach((code) => observer.observe(code));
    }
})();
