// Intentional override of the pinned theme filter. Enhances tag links with
// keyboard toggles and a live count; without JavaScript, links still navigate.
// Avoid template literals: the release asset graph treats them as dynamic
// loader sites (scripts/pipeline/asset_graph.py).
document.addEventListener('DOMContentLoaded', () => {
    const filterContainer = document.querySelector('.filter-controls');
    if (!filterContainer) return;
    const cards = document.querySelectorAll(filterContainer.dataset.filterItems || '.card');
    const filterLinks = filterContainer.querySelectorAll('a[data-filter]');
    const status = filterContainer.parentElement.querySelector('.filter-status');
    const noun = filterContainer.dataset.filterNoun || 'items';
    if (!cards.length || !filterLinks.length) return;
    filterLinks.forEach(link => {
        link.setAttribute('role', 'button');
        link.setAttribute('aria-pressed', link.classList.contains('active') ? 'true' : 'false');
    });

    const linkMap = new Map(
        Array.from(filterLinks).map(link => [link.dataset.filter, link])
    );

    const cardData = Array.from(cards).map(card => ({
        element: card,
        tags: card.dataset.tags?.toLowerCase().split(',').filter(Boolean) ?? []
    }));

    function getTagSlugFromUrl(url) {
        return url.split('/').filter(Boolean).pop();
    }

    function getFilterFromHash() {
        if (!window.location.hash) return 'all';
        let hash;
        try {
            hash = decodeURIComponent(window.location.hash.slice(1));
        } catch {
            return 'all'; // A malformed escape such as "#%" selects no filter.
        }
        const matchingLink = Array.from(filterLinks).find(link =>
            getTagSlugFromUrl(link.getAttribute('href')) === hash
        );
        return matchingLink?.dataset.filter ?? 'all';
    }

    function announce(filterValue, visible) {
        if (!status) return;
        const label = filterValue === 'all' ? 'all' : '“' + (linkMap.get(filterValue)?.textContent.trim() ?? filterValue) + '”';
        status.textContent = 'Showing ' + visible + ' of ' + cardData.length + ' ' + noun + ' (' + label + ').';
    }

    function setActiveFilter(filterValue, updateHash = true) {
        if (updateHash) {
            if (filterValue === 'all') {
                history.pushState(null, '', window.location.pathname + window.location.search);
            } else {
                const activeLink = linkMap.get(filterValue);
                if (activeLink) {
                    const tagSlug = getTagSlugFromUrl(activeLink.getAttribute('href'));
                    history.pushState(null, '', '#' + tagSlug);
                }
            }
        }
        requestAnimationFrame(() => {
            filterLinks.forEach(link => {
                const isActive = link.dataset.filter === filterValue;
                link.classList.toggle('active', isActive);
                link.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });
            let visible = 0;
            cardData.forEach(({ element, tags }) => {
                const shouldShow = filterValue === 'all' || tags.includes(filterValue);
                element.style.display = shouldShow ? '' : 'none';
                element.setAttribute('aria-hidden', shouldShow ? 'false' : 'true');
                if (shouldShow) visible += 1;
            });
            announce(filterValue, visible);
        });
    }

    filterContainer.addEventListener('click', e => {
        const link = e.target.closest('a[data-filter]');
        if (!link) return;
        e.preventDefault();
        setActiveFilter(link.dataset.filter);
    });

    filterContainer.addEventListener('keydown', e => {
        const link = e.target.closest('a[data-filter]');
        if (!link) return;
        if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            link.click();
        }
    });

    window.addEventListener('popstate', () => {
        const filter = getFilterFromHash();
        // "Skip to content" and heading anchors change the hash too, but
        // choose no filter.
        if (filter === 'all' && window.location.hash) return;
        setActiveFilter(filter, false);
    });

    const initialFilter = getFilterFromHash();
    if (initialFilter !== 'all') {
        setActiveFilter(initialFilter, false);
    }
});
