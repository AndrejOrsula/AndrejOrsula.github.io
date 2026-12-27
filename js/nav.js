// Mobile navigation for templates/partials/nav.html, and the scheme passed to
// full-page demos. Loaded as an external deferred script on every page so the
// Content-Security-Policy needs no 'unsafe-inline'.
(function () {
    "use strict";

    var btn = document.querySelector(".nav-hamburger");
    var nav = document.querySelector(".navbar");
    if (!btn || !nav) return;

    function isOpen() {
        return nav.classList.contains("nav-open");
    }

    function setOpen(open, restoreFocus) {
        nav.classList.toggle("nav-open", open);
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        if (!open && restoreFocus) btn.focus();
    }

    // The search modal is opened from inside the menu; interacting with it
    // must not close the menu that holds the control focus returns to.
    function inSearchModal(node) {
        return Boolean(node && node.closest && node.closest("#searchModal"));
    }

    btn.addEventListener("click", function () {
        setOpen(!isOpen(), false);
    });

    nav.querySelectorAll(".nav-navs .nav-links").forEach(function (a) {
        a.addEventListener("click", function () {
            setOpen(false, false);
        });
    });

    document.addEventListener("click", function (e) {
        if (isOpen() && !nav.contains(e.target) && !inSearchModal(e.target)) setOpen(false, false);
    });

    // Browsers may restore the page as it was left; Back should not return to
    // an open menu, which a search result opened from it leaves behind.
    window.addEventListener("pagehide", function () {
        setOpen(false, false);
    });

    nav.addEventListener("focusout", function (e) {
        var next = e.relatedTarget;
        if (isOpen() && next && !nav.contains(next) && !inSearchModal(next)) setOpen(false, false);
    });

    // While the search modal is open, Escape closes only the modal, even after
    // a click on its text has left the focus on the body. The search script
    // runs later, so the modal is still open here.
    document.addEventListener("keydown", function (e) {
        var modal = document.getElementById("searchModal");
        if (modal && modal.style.display === "block") return;
        if (e.key === "Escape" && isOpen()) setOpen(false, true);
    });

    var sb = nav.querySelector(".search-icon");
    var ts = nav.querySelector(".theme-switcher");
    var dd = nav.querySelector(".nav-navs");
    var ac = nav.querySelector(".nav-actions");
    if (dd && ac) {
        var row = document.createElement("div");
        row.className = "nav-tools-row";
        // The menu collapses through 62.5em (sass/style.scss): 1000px at the
        // usual 16px default, wider when the reader sets a larger one.
        var mq = window.matchMedia("(max-width: 62.5em)");
        var syncTools = function (e) {
            // Moving a node drops its focus; hand it back after the move.
            var active = document.activeElement;
            if (e.matches) {
                if (sb) row.appendChild(sb);
                if (ts) row.appendChild(ts);
                dd.appendChild(row);
            } else {
                if (sb) ac.appendChild(sb);
                if (ts) ac.appendChild(ts);
                if (row.parentNode) row.parentNode.removeChild(row);
                setOpen(false, false);
            }
            if (active && (active === sb || active === ts) && document.activeElement !== active) active.focus();
        };
        mq.addEventListener("change", syncTools);
        syncTools(mq);
    }
}());

// Scrolling is smooth from here on (sass/style.scss): the jump to the fragment
// that the page opened with is over.
window.addEventListener("load", function () {
    setTimeout(function () {
        document.documentElement.classList.add("is-loaded");
    }, 0);
});

// A full-page demo that another repository publishes may still pick its scheme
// from the system, but every demo honors a #light or #dark fragment (demo kit
// v1), so a link marked data-demo-theme carries the page's scheme as one when
// followed; until then its href stays clean for crawlers and copied links.
(function () {
    "use strict";

    function withTheme(event) {
        var link = event.target.closest && event.target.closest("a[data-demo-theme]");
        var theme = document.documentElement.getAttribute("data-theme");
        if (!link || (theme !== "light" && theme !== "dark")) return;
        var originalHref = link.getAttribute("href");
        var url = new URL(link.href);
        url.hash = theme;
        link.href = url.href;
        setTimeout(function () {
            if (link.href !== url.href) return;
            if (originalHref === null) link.removeAttribute("href");
            else link.setAttribute("href", originalHref);
        }, 0);
    }

    document.addEventListener("click", withTheme, true);
    document.addEventListener("auxclick", withTheme, true);
}());
