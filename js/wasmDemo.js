(function () {
    "use strict";

    if (document.documentElement.dataset.wasmDemoScriptBound === "true") return;
    document.documentElement.dataset.wasmDemoScriptBound = "true";

    // Two bounded stages. Navigation runs from the HEAD
    // preflight to the iframe `load` of the requested document, which the
    // demos' WASM preload delays: about 1.2 MB gzipped, so 45 s covers the
    // slowest DevTools network preset (400 kbit/s, 2 s round trips) with room
    // to spare. Readiness runs from that `load` to the demo's protocol-1
    // `wasm-demo-ready`: compiling and starting the WASM.
    var NAVIGATION_TIMEOUT_MS = 45000;
    var READINESS_TIMEOUT_MS = 30000;
    var containers = Array.prototype.slice.call(document.querySelectorAll("[data-wasm-demo]"));
    var records = new WeakMap();
    var focusRevision = 0;

    document.addEventListener("focusin", function () { focusRevision += 1; }, true);

    function getRecord(container) {
        var record = records.get(container);
        if (!record) {
            record = { generation: 0, navigationTimer: null, readinessTimer: null, viewport: null, deferred: false,
                abort: null, frame: null, navigationStarted: false, documentLoaded: false,
                focusIntent: false, focusRevision: 0, hinted: false, hintTimer: null };
            records.set(container, record);
        }
        return record;
    }

    function setStatus(container, message, visible, isError) {
        var status = container.querySelector(".wasm-status");
        if (!status) return;
        status.textContent = message;
        status.hidden = !visible;
        status.setAttribute("aria-live", isError ? "assertive" : "polite");
        status.setAttribute("role", isError ? "alert" : "status");
    }

    // `mode` is "retry", "idle" or empty (visibility only). The button is named
    // by its visible text; a project overlay's aria-label only appends the demo
    // title after that text, so the visible label stays part of the name.
    function setOverlay(container, visible, mode) {
        var overlay = container.querySelector(".wasm-overlay");
        if (!overlay) return;
        overlay.hidden = !visible;
        overlay.style.display = visible ? "" : "none";
        if (!mode) return;
        var text = mode === "retry" ? "Try again" : "Run demo";
        var buttonLabel = overlay.querySelector(".wasm-btn");
        if (buttonLabel) buttonLabel.textContent = text;
        if (overlay.hasAttribute("aria-label")) {
            var frame = container.querySelector(".wasm-iframe");
            var demoTitle = frame ? frame.getAttribute("title") : "";
            overlay.setAttribute("aria-label", demoTitle ? text + ": " + demoTitle : text);
        }
    }

    function clearWatchdogs(record) {
        if (record.navigationTimer !== null) window.clearTimeout(record.navigationTimer);
        if (record.readinessTimer !== null) window.clearTimeout(record.readinessTimer);
        if (record.viewport) record.viewport.disconnect();
        record.navigationTimer = null;
        record.readinessTimer = null;
        record.viewport = null;
        record.deferred = false;
    }

    function cancelPending(container) {
        var record = getRecord(container);
        record.generation += 1;
        clearWatchdogs(record);
        if (record.abort) record.abort.abort();
        record.abort = null;
        return record;
    }

    function setFrameVisibility(container, visible) {
        var frame = container.querySelector(".wasm-iframe");
        if (frame) frame.hidden = !visible;
        var poster = container.querySelector(".wasm-poster");
        if (poster) poster.hidden = visible;
    }

    function showError(container, message, generation) {
        var record = getRecord(container);
        if (generation !== undefined && generation !== record.generation) return;
        var wasLoading = container.dataset.wasmState === "loading";
        // Read before the frame is replaced, which drops focus held inside it.
        // Only the frame and the Close button go; the full-page link stays.
        var active = document.activeElement;
        var hadFocus = !!active && container.contains(active) && active.matches(".wasm-iframe, .wasm-unload");
        var detail = message || "The demo is unavailable.";
        cancelPending(container);
        replaceFrame(container);
        container.dataset.wasmState = "error";
        container.removeAttribute("aria-busy");
        container.classList.remove("wasm-loaded");
        container.classList.add("wasm-error");
        setFrameVisibility(container, false);
        setStatus(container, detail, true, true);
        setOverlay(container, true, "retry");
        var unload = container.querySelector(".wasm-unload");
        if (unload) unload.hidden = true;
        var overlay = container.querySelector(".wasm-overlay");
        // Startup keeps a keyboard activation's intent; a failure moves focus
        // from what it takes away, as from an autoplay demo that no click
        // started, and never from elsewhere on the page.
        if (overlay && (hadFocus || (wasLoading && record.focusIntent && record.focusRevision === focusRevision))) overlay.focus();
        record.focusIntent = false;
    }

    // Each watchdog belongs to one stage of one generation; a callback that
    // outlived its stage, its generation or the loading state does nothing.
    function startWatchdog(container, record, stage) {
        var key = stage === "navigation" ? "navigationTimer" : "readinessTimer";
        if (record[key] !== null || container.dataset.wasmState !== "loading") return;
        var generation = record.generation;
        var timer = window.setTimeout(function () {
            if (record[key] !== timer || generation !== record.generation || container.dataset.wasmState !== "loading") return;
            record[key] = null;
            showError(container, null, generation);
        }, stage === "navigation" ? NAVIGATION_TIMEOUT_MS : READINESS_TIMEOUT_MS);
        record[key] = timer;
    }

    // The stage still pending: navigation until the requested document loads,
    // then readiness. A deferred autoplay frame arms nothing until it is seen.
    function armWatchdog(container, record) {
        if (record.deferred) return;
        startWatchdog(container, record, record.documentLoaded ? "readiness" : "navigation");
    }

    // A lazy autoplay frame gets its `src` as the page loads, but the browser
    // loads it only near the viewport, so its stages start once it is in view,
    // whether or not its document has loaded meanwhile. Without
    // IntersectionObserver the frame counts as visible, so its startup is
    // still bounded.
    function deferUntilVisible(container, record) {
        if (!window.IntersectionObserver) {
            armWatchdog(container, record);
            return;
        }
        var observer = new window.IntersectionObserver(function (entries) {
            if (record.viewport !== observer || !entries.some(function (entry) { return entry.isIntersecting; })) return;
            observer.disconnect();
            record.viewport = null;
            record.deferred = false;
            armWatchdog(container, record);
        });
        record.viewport = observer;
        record.deferred = true;
        observer.observe(container);
    }

    function markLoaded(container, generation) {
        var record = getRecord(container);
        if (generation !== undefined && generation !== record.generation) return;
        if (container.dataset.wasmState !== "loading") return;
        container.dataset.wasmState = "loaded";
        container.removeAttribute("aria-busy");
        container.classList.remove("wasm-error");
        container.classList.add("wasm-loaded");
        setFrameVisibility(container, true);
        setStatus(container, "", false, false);
        setOverlay(container, false, "");
        var unload = container.querySelector(".wasm-unload");
        if (unload) unload.hidden = false;
        clearWatchdogs(record);
        if (record.abort) record.abort.abort();
        record.abort = null;
        if (record.focusIntent && record.focusRevision === focusRevision) {
            var frame = container.querySelector(".wasm-iframe");
            if (frame) frame.focus();
        }
        record.focusIntent = false;
    }

    function replaceFrame(container) {
        var oldFrame = container.querySelector(".wasm-iframe");
        if (!oldFrame) return null;
        var replacement = oldFrame.cloneNode(false);
        replacement.removeAttribute("srcdoc");
        replacement.setAttribute("src", "about:blank");
        oldFrame.replaceWith(replacement);
        var record = getRecord(container);
        record.frame = replacement;
        record.navigationStarted = false;
        record.documentLoaded = false;
        bindFrame(container, replacement);
        return replacement;
    }

    function failHttp(container, generation, response) {
        if (response.status >= 400 && response.status !== 405 && response.status !== 501) {
            showError(container, null, generation);
            return true;
        }
        return false;
    }

    // An embedded document sees the system color scheme, not the page's theme
    // toggle, so a calculator demo gets the page theme as `#light` or `#dark`
    // and follows changes to it (demos/calc/src/lib.rs).
    function pageTheme() {
        var theme = document.documentElement.getAttribute("data-theme");
        if (theme === "light" || theme === "dark") return theme;
        return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }

    function themedSource(container, source) {
        return container.dataset.demoKind === "project" ? source : source.split("#")[0] + "#" + pageTheme();
    }

    function syncThemes() {
        containers.forEach(function (container) {
            if (container.dataset.demoKind === "project") return;
            var frame = container.querySelector(".wasm-iframe");
            var current;
            try { current = frame && frame.contentWindow.location.href; } catch (_) { return; }
            if (!current || current === "about:blank") return;
            var themed = themedSource(container, current);
            // A fragment-only navigation: the demo keeps running and no
            // history entry is added.
            if (themed !== current) frame.contentWindow.location.replace(themed);
        });
    }

    function setFrameSource(record, frame, source) {
        record.navigationStarted = true;
        frame.setAttribute("src", source);
    }

    function navigate(container, source, generation) {
        var record = getRecord(container);
        var frame = container.querySelector(".wasm-iframe");
        if (!frame || generation !== record.generation) return;
        if (!window.fetch) {
            setFrameSource(record, frame, themedSource(container, source));
            return;
        }

        var abort = typeof window.AbortController === "function" ? new window.AbortController() : null;
        record.abort = abort;
        var options = { method: "HEAD", credentials: "same-origin", cache: "no-store" };
        if (abort) options.signal = abort.signal;
        window.fetch(source, options).then(function (response) {
            if (generation !== record.generation || container.dataset.wasmState !== "loading") return;
            if (!failHttp(container, generation, response)) setFrameSource(record, frame, themedSource(container, source));
        }, function (error) {
            if (generation !== record.generation || container.dataset.wasmState !== "loading" ||
                (error && error.name === "AbortError")) return;
            // Without a connection the frame would show the browser's own
            // error page until the watchdog gave up on it.
            if (window.navigator.onLine === false) {
                showError(container, "You are offline.", generation);
                return;
            }
            setFrameSource(record, frame, themedSource(container, source));
        });
    }

    function activate(container, keyboardInitiated) {
        if (container.dataset.wasmState === "loading" || container.dataset.wasmState === "loaded") return;
        var frame = container.querySelector(".wasm-iframe");
        if (!frame) return;
        var source = frame.getAttribute("data-src");
        if (!source) {
            showError(container);
            return;
        }
        var record = cancelPending(container);
        frame = replaceFrame(container);
        if (!frame) return;
        record.frame = frame;
        var generation = record.generation;
        record.focusIntent = keyboardInitiated === true;
        record.focusRevision = focusRevision;
        record.hinted = false;
        container.dataset.wasmState = "loading";
        container.setAttribute("aria-busy", "true");
        container.classList.remove("wasm-error");
        container.classList.add("wasm-loaded");
        setFrameVisibility(container, true);
        setStatus(container, "Loading interactive demo…", true, false);
        setOverlay(container, false, "");
        var unload = container.querySelector(".wasm-unload");
        if (unload) unload.hidden = false;

        startWatchdog(container, record, "navigation");
        navigate(container, source, generation);
    }

    function unload(container) {
        var record = cancelPending(container);
        record.focusIntent = false;
        var wasActive = container.dataset.wasmState === "loading" || container.dataset.wasmState === "loaded";
        var frame = replaceFrame(container);
        if (!frame) return;
        record.frame = frame;
        container.dataset.wasmState = "idle";
        container.removeAttribute("aria-busy");
        container.classList.remove("wasm-loaded", "wasm-error");
        setFrameVisibility(container, false);
        setOverlay(container, true, "idle");
        setStatus(container, wasActive ? "Demo closed." : "", wasActive, false);
        var overlay = container.querySelector(".wasm-overlay");
        if (overlay) overlay.focus();
        var unloadButton = container.querySelector(".wasm-unload");
        if (unloadButton) unloadButton.hidden = true;
    }

    // eframe keeps Tab for moving between its own widgets (Chromium and WebKit
    // honour that), so keyboard focus could never leave a running egui demo.
    // Escape hands it back to the page, and the first Tab the demo keeps says
    // so for a moment, as the hint covers the foot of the demo. Demos built
    // from HTML controls keep their keys.
    var ESCAPE_HINT = "Press Esc to return to the page.";
    var ESCAPE_HINT_MS = 4000;

    function holdsEguiFocus(doc) {
        var active = doc.activeElement;
        if (!active) return false;
        if (active.tagName === "CANVAS") return true;
        // eframe's text input for keyboard and IME entry sits beside its canvas.
        var previous = active.previousElementSibling;
        return active.tagName === "INPUT" && previous !== null && previous.tagName === "CANVAS";
    }

    function clearHint(container) {
        var status = container.querySelector(".wasm-status");
        if (status && !status.hidden && status.textContent === ESCAPE_HINT) setStatus(container, "", false, false);
    }

    // Focuses the page's next keyboard stop after the frame; without one,
    // focus at least leaves the demo's widgets for its document. The demo's
    // own focus goes first: eframe refocuses its canvas on every frame while
    // the canvas is still its document's active element, even after the page
    // has focused something else, and Firefox lets that pull focus back.
    function leaveFrame(frame, doc) {
        if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur();
        var candidates = document.querySelectorAll("a[href], button, input, select, textarea, iframe, [tabindex]");
        for (var i = 0; i < candidates.length; i += 1) {
            var candidate = candidates[i];
            if (!(frame.compareDocumentPosition(candidate) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
            if (candidate.tabIndex < 0 || candidate.disabled || candidate.getClientRects().length === 0 ||
                window.getComputedStyle(candidate).visibility !== "visible") continue;
            candidate.focus();
            if (document.activeElement === candidate) return;
        }
    }

    function guardKeyboard(container, frame) {
        var view, doc;
        try {
            view = frame.contentWindow;
            doc = frame.contentDocument;
        } catch (_) {
            return;
        }
        if (!view || !doc) return;
        view.addEventListener("keydown", function (event) {
            if (frame !== container.querySelector(".wasm-iframe") || !holdsEguiFocus(doc)) return;
            if (event.key === "Escape") {
                clearHint(container);
                leaveFrame(frame, doc);
            } else if (event.key === "Tab" && container.dataset.wasmState === "loaded") {
                // Only the demo's own handlers, which run after this one, can
                // keep the key, so look once the event has been dispatched.
                window.setTimeout(function () {
                    var record = getRecord(container);
                    if (record.hinted || !event.defaultPrevented || container.dataset.wasmState !== "loaded" ||
                        frame !== container.querySelector(".wasm-iframe")) return;
                    record.hinted = true;
                    setStatus(container, ESCAPE_HINT, true, false);
                    // A hint from an earlier run of the demo must not cut this one short.
                    window.clearTimeout(record.hintTimer);
                    record.hintTimer = window.setTimeout(function () { clearHint(container); }, ESCAPE_HINT_MS);
                }, 0);
            }
        }, true);
        view.addEventListener("blur", function () { clearHint(container); });
    }

    function bindFrame(container, frame) {
        frame.addEventListener("load", function () {
            if (frame !== container.querySelector(".wasm-iframe")) return;
            if (isRequestedDocumentLoaded(frame)) guardKeyboard(container, frame);
            var record = getRecord(container);
            if (container.dataset.wasmState !== "loading") return;
            if (!record.navigationStarted || !isRequestedDocumentLoaded(frame) || record.documentLoaded) return;
            // A loaded document is not a running demo: only its protocol-1
            // `wasm-demo-ready` marks it loaded.
            record.documentLoaded = true;
            if (record.navigationTimer !== null) window.clearTimeout(record.navigationTimer);
            record.navigationTimer = null;
            armWatchdog(container, record);
        });
        frame.addEventListener("error", function () {
            if (frame === container.querySelector(".wasm-iframe")) showError(container);
        });
    }

    function isRequestedDocumentLoaded(frame) {
        try {
            var current = frame.contentDocument;
            if (!current || current.readyState !== "complete") return false;
            var currentUrl = new URL(current.URL || current.location.href, window.location.href);
            var requestedUrl = new URL(frame.getAttribute("data-src"), window.location.href);
            currentUrl.hash = "";
            requestedUrl.hash = "";
            return currentUrl.href === requestedUrl.href;
        } catch (_) {
            return false;
        }
    }

    function bindContainer(container) {
        if (container.dataset.wasmBound === "true") return;
        container.dataset.wasmBound = "true";
        var frame = container.querySelector(".wasm-iframe");
        var overlay = container.querySelector(".wasm-overlay");
        if (!frame) return;
        var record = getRecord(container);
        record.frame = frame;
        bindFrame(container, frame);

        if (overlay) {
            overlay.addEventListener("click", function (event) {
                activate(container, event.detail === 0 && document.activeElement === overlay);
            });
            overlay.addEventListener("keydown", function (event) {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    activate(container, true);
                }
            });
        }
        var unloadButton = container.querySelector(".wasm-unload");
        if (unloadButton) unloadButton.addEventListener("click", function () { unload(container); });

        // An autoplay demo starts here, not from `src` in the markup: this
        // script is deferred, so a frame the parser had started could report
        // ready before the message listener below was added, and its watchdog
        // would then replace a running demo.
        var source = frame.getAttribute("data-src");
        if (container.hasAttribute("data-wasm-autoplay") && source) {
            container.dataset.wasmState = "loading";
            container.classList.add("wasm-loaded");
            if (container.dataset.demoKind === "project") container.setAttribute("aria-busy", "true");
            setFrameVisibility(container, true);
            setFrameSource(record, frame, themedSource(container, source));
            if (frame.getAttribute("loading") === "lazy") {
                deferUntilVisible(container, record);
            } else {
                startWatchdog(container, record, "navigation");
            }
        } else {
            container.dataset.wasmState = "idle";
            setFrameVisibility(container, false);
        }
    }

    containers.forEach(bindContainer);

    if (window.MutationObserver) {
        new window.MutationObserver(syncThemes).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    }
    if (window.matchMedia) {
        var systemScheme = window.matchMedia("(prefers-color-scheme: dark)");
        if (systemScheme.addEventListener) systemScheme.addEventListener("change", syncThemes);
    }

    window.addEventListener("message", function (event) {
        var data = event.data;
        if (!data || typeof data !== "object" || Array.isArray(data)) return;
        containers.forEach(function (container) {
            var frame = container.querySelector(".wasm-iframe");
            if (!frame || event.source !== frame.contentWindow) return;
            var source = frame.getAttribute("data-src");
            var expectedOrigin;
            try { expectedOrigin = new URL(source, window.location.href).origin; } catch (_) { return; }
            if (event.origin !== expectedOrigin) return;
            // Message protocol 1, shared by every demo, embedded or project.
            if (data.protocol !== 1 || typeof data.id !== "string" || data.id !== container.getAttribute("data-demo-id")) return;
            if (data.type === "wasm-demo-ready") {
                if (typeof data.build !== "string" || data.build.trim().length === 0) return;
                markLoaded(container, getRecord(container).generation);
            } else if (data.type === "wasm-demo-error") {
                var includesBuild = Object.prototype.hasOwnProperty.call(data, "build");
                var hasBuild = typeof data.build === "string" && data.build.trim().length > 0;
                if (includesBuild && !hasBuild) return;
                if (!hasBuild && (data.phase !== "startup" || container.dataset.wasmState !== "loading")) return;
                var message = typeof data.message === "string" && data.message.trim() ? data.message : null;
                showError(container, message, getRecord(container).generation);
            }
        });
    });
}());
