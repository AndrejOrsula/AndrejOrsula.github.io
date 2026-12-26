(function () {
    "use strict";

    var resetDelay = 1500;

    function relatedElement(button, selector) {
        var entry = button.closest(".publication-entry");
        return entry ? entry.querySelector(selector) : null;
    }

    // The status is a live region that stays rendered (visually hidden when
    // idle) so screen readers announce text changes; never toggle `hidden`.
    function setStatus(button, text, visible) {
        var status = relatedElement(button, ".publication-copy-status");
        if (!status) return;
        status.textContent = text;
        status.classList.toggle("visually-hidden", !visible);
    }

    function showFallback(button) {
        var fallback = relatedElement(button, ".publication-citation-fallback");
        if (!fallback) return;
        fallback.hidden = false;
        // Take focus from the button (or from the page, where a click leaves
        // buttons unfocused), never from wherever the visitor has moved since.
        var active = document.activeElement;
        if (!active || active === document.body || active === button || active === fallback) {
            fallback.focus();
            fallback.select();
        }
    }

    function hideFallback(button) {
        var fallback = relatedElement(button, ".publication-citation-fallback");
        if (fallback) fallback.hidden = true;
    }

    function clearResetTimer(button) {
        if (button.publicationResetTimer) {
            window.clearTimeout(button.publicationResetTimer);
            button.publicationResetTimer = null;
        }
    }

    function restoreButton(button) {
        var label = button.querySelector("span");
        var icon = button.querySelector("svg");
        if (label) label.textContent = "BibTeX";
        if (icon) icon.style.display = "";
        button.classList.remove("copied");
    }

    function copyCitation(button) {
        if (button.dataset.copyState === "pending") return;

        var citation = button.getAttribute("data-bibtex");
        if (!citation) return;

        var label = button.querySelector("span");
        var icon = button.querySelector("svg");
        var clipboard = window.navigator && window.navigator.clipboard;
        var writeText = clipboard && typeof clipboard.writeText === "function"
            ? clipboard.writeText.bind(clipboard)
            : null;

        clearResetTimer(button);
        restoreButton(button);
        button.dataset.copyState = "pending";
        // aria-disabled (not disabled) keeps keyboard focus on the button; the
        // copyState guard above ignores activations while pending.
        button.setAttribute("aria-disabled", "true");

        var write = writeText
            ? Promise.resolve().then(function () { return writeText(citation); })
            : Promise.reject(new Error("Clipboard API unavailable"));

        write.then(function () {
            if (label) label.textContent = "Copied!";
            if (icon) icon.style.display = "none";
            button.classList.add("copied");
            hideFallback(button);
            // The button already reads "Copied!"; the message is for screen readers only.
            setStatus(button, "Citation copied to clipboard.", false);
            button.publicationResetTimer = window.setTimeout(function () {
                restoreButton(button);
                setStatus(button, "", false);
            }, resetDelay);
        }, function () {
            restoreButton(button);
            setStatus(button, "Copy unavailable. Select the citation below.", true);
            showFallback(button);
        }).then(function () {
            button.dataset.copyState = "idle";
            button.removeAttribute("aria-disabled");
        });
    }

    if (document.documentElement.dataset.publicationsClipboardBound === "true") return;
    document.documentElement.dataset.publicationsClipboardBound = "true";
    document.addEventListener("click", function (event) {
        var target = event.target;
        var button = target && target.closest ? target.closest(".publication-copy-bib") : null;
        if (button) copyCitation(button);
    });
    // Escape dismisses a shown fallback and returns focus to its button.
    document.addEventListener("keydown", function (event) {
        var target = event.target;
        if (event.key !== "Escape" || !target || !target.matches || !target.matches(".publication-citation-fallback")) return;
        var entry = target.closest(".publication-entry");
        var button = entry ? entry.querySelector(".publication-copy-bib") : null;
        target.hidden = true;
        if (button) {
            setStatus(button, "", false);
            button.focus();
        }
    });
}());
