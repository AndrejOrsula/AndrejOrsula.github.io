// Adds the web-font faces embedded in the stylesheets (sass/_site_fonts.scss
// and sass/article_fonts.scss) again, built from their bytes. A face built
// from bytes loads at once, while a stylesheet face starts decoding only when
// layout first needs it: Chromium and WebKit could then paint before it was
// ready, with the text invisible and laid out in the fallback font for a
// frame. As a parser-blocking script, this one runs after the stylesheets
// above it have loaded and before the first layout. Being added last, these
// faces are the ones every engine renders; without JavaScript the stylesheet
// faces still render, and only that first frame can differ.
(function () {
    "use strict";

    if (typeof FontFace !== "function" || !document.fonts) return;
    var prefix = "data:font/woff2;base64,";
    var base64 = /^[A-Za-z0-9+/=]+/;

    function descriptor(rule, name) {
        return rule.style.getPropertyValue(name).trim();
    }

    function add(rule) {
        var source = descriptor(rule, "src");
        var start = source.indexOf(prefix);
        var data = start < 0 ? null : base64.exec(source.slice(start + prefix.length));
        if (!data) return;
        var binary = atob(data[0]);
        var bytes = new Uint8Array(binary.length);
        for (var index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
        var descriptors = {};
        if (descriptor(rule, "font-weight")) descriptors.weight = descriptor(rule, "font-weight");
        if (descriptor(rule, "unicode-range")) descriptors.unicodeRange = descriptor(rule, "unicode-range");
        // Engines serialize the family quoted (34 and 39 are the quote marks).
        var family = descriptor(rule, "font-family");
        var quote = family.charCodeAt(0);
        if ((quote === 34 || quote === 39) && family.charCodeAt(family.length - 1) === quote) family = family.slice(1, -1);
        try {
            document.fonts.add(new FontFace(family, bytes, descriptors));
        } catch (error) {
            // The stylesheet's own face still applies.
        }
    }

    for (var sheet = 0; sheet < document.styleSheets.length; sheet += 1) {
        var rules;
        try {
            rules = document.styleSheets[sheet].cssRules;
        } catch (error) {
            continue;
        }
        for (var rule = 0; rule < rules.length; rule += 1) {
            if (rules[rule] instanceof CSSFontFaceRule) add(rules[rule]);
        }
    }
})();
