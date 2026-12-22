/*!
 * Web UI Code - https://webui.stoicdreams.com/components#webui-code
 * A component for displaying code snippets.
 * Authored by Erik Gassler - Stoic Dreams
 * Copyright © 2024-2025 Stoic Dreams - https://www.stoicdreams.com
 * Licensed under the MIT license or the Apache License 2.0, at your option - https://github.com/StoicDreams/MyFiCDN#license
 */
"use strict"
{
    function quotedSegment(rgx, text) {
        return text.replace(rgx, (match) => {
            const q = match[0];
            const inner = match.slice(1, -1);
            return `<span class="quote">${q}</span><span class="string">${inner}</span><span class="quote">${q}</span>`;
        });
    }
    function openTag(rgx, text) {
        return text.replace(rgx, () => {
            return text.replace(rgx, '<span class="symbol">&lt;</span><span class="selector-tag">$1</span>$2');
        });
    }
    function closeTag(rgx, text) {
        return text.replace(rgx, '<span class="symbol">&lt;/</span><span class="selector-tag">$1</span><span class="symbol c1">&gt;</span>');
    }
    function attributeEquals(rgx, text) {
        return text.replace(rgx, '<span class="attribute">$1</span><span class="symbol">=</span>');
    }
    function attribute(rgx, text) {
        return text.replace(rgx, '<span class="attribute">$1</span>');
    }
    function highlightHtmlTagDef(rgx, text) {
        return text.replace(rgx, (_, tag, tagdef) => {
            return `<span class="symbol">&lt;</span><span class="selector-tag">${tag}</span>${highlightCode(tagdef, 'htmltagdef')}<span class="symbol c2">&gt;</span>`;
        });
    }
    const jsPatterns = [
        { regex: /(".*?"|'.*?'|`[\s\S]*?`)/g, class: 'string' },
        { regex: /(\/\/.*|\/\*[\s\S]*?\*\/)/g, class: 'comment' },
        { regex: /\b(const|let|var|function|return|if|else|for|while|do|break|continue|switch|case|default|try|catch|finally|throw|new|this|class|extends|super|import|export|await|async|of|console)\b/g, class: 'keyword' },
        { regex: /\b(\d+(\.\d+)?)\b/g, class: 'number' },
        { regex: /(=&gt;|&gt;|&lt;|&amp;|;)/g, class: 'symbol' },
        { regex: /[\+\-\*\/=><!&|\(\)\{\}\[\]\.,]/g, class: 'operator' },
        { regex: /\b([A-Za-z-_]+[A-Za-z0-9-_])\b/g, class: 'selector-tag' }
    ];
    const cssPatterns = [
        { regex: /(\/\*[\s\S]*?\*\/)/g, class: 'comment' },
        { regex: /(".*?"|'.*?')/g, class: 'string' },
        { regex: /\b(color|font-family|font-size|background-color|padding|margin|border|box-shadow|display|width|height)\b/g, class: 'property' },
        { regex: /\b(\.[a-zA-Z0-9_-]+|#[a-zA-Z0-9_-]+|\b[a-zA-Z]+)/g, class: 'selector-tag' },
        { regex: /\b(\d+(\.\d+)?(px|em|rem|%|vh|vw|ch)?)\b/g, class: 'number' },
    ];
    const terminalPatterns = [
        { regex: /^[\s]*([a-zA-Z0-9_-]+@[a-zA-Z0-9_-]+:[^\$#\n]+[\$#]|PS [A-Za-z]:\\[^>\n]*>|[\$#>])(?=\s)/gm, class: 'meta' },
        { regex: /( --?[a-zA-Z0-9-]+)/g, class: 'attribute' },
        { regex: /(".*?"|'.*?'|`.*?`)/g, class: 'string' },
        { regex: /\b(npm|yarn|pnpm|npx|node|yo|cd|code|git|docker|ls|mkdir|rm|cp|mv|echo|cat|grep|sudo|apt|brew|install|init)\b/g, class: 'built_in' },
        { regex: /(?:\/[a-zA-Z0-9_-]+)+|[A-Za-z]:\\[a-zA-Z0-9_\\\-]*/g, class: 'string' },
        { regex: /(#\s.*)/g, class: 'comment' }
    ];
    // Proxy Terminal's shell (proxsh): its flags start with -, and // is part of an address, so neither is a comment.
    const proxshPatterns = [
        { regex: /("(?:\\.|[^"\\])*"|'[^']*')/g, class: 'string' },
        { regex: /(#(?:\s|!).*)/g, class: 'comment' },
        { regex: /(\$\{?[A-Za-z_][A-Za-z0-9_]*\}?|\$[0-9?])/g, class: 'variable' },
        { regex: /(?<![^\s(])(--?[A-Za-z][A-Za-z0-9-]*)/g, class: 'attribute' },
        { regex: /(?<![A-Za-z0-9_.-])(let|global|script|export|unset|fn|params|if|else|for|in|while|loop|switch|case|default|break|continue|return|exit|try|catch|finally|throw)(?![A-Za-z0-9_.-])/g, class: 'keyword' },
        { regex: /(?<![A-Za-z0-9_.-])(\d+(?:\.\d+)?)(?![A-Za-z0-9_-])/g, class: 'number' }
    ];
    const languages = {
        javascript: { patterns: jsPatterns },
        bash: { patterns: terminalPatterns },
        powershell: { patterns: terminalPatterns },
        pwsh: { patterns: terminalPatterns },
        console: { patterns: terminalPatterns },
        terminal: { patterns: terminalPatterns },
        proxsh: { patterns: proxshPatterns },
        typescript: {
            patterns: [
                { regex: /\b(interface|type|public|private|protected|readonly|export)\b/g, class: 'keyword' },
                ...jsPatterns
            ]
        },
        python: {
            patterns: [
                { regex: /(".*?"|'.*?')/g, class: 'string' },
                { regex: /(#.*)/g, class: 'comment' },
                { regex: /\b(def|class|if|elif|else|for|in|while|return|import|as|from|with|try|except|finally|None|True|False)\b/g, class: 'keyword' },
                { regex: /\b(\d+(\.\d+)?)\b/g, class: 'number' },
                { regex: /[\+\-\*\/=><!&|\(\)\{\}\[\]\.]/g, class: 'operator' }
            ]
        },
        htmltagdef: {
            patterns: [
                { regex: /(".*?"|'.*?')/g, class: quotedSegment },
                { regex: /([A-Za-z0-9-]+)=/g, class: attributeEquals },
                { regex: /([A-Za-z0-9-]+)/g, class: attribute },
            ]
        },
        html: {
            patterns: [
                { regex: /(&lt;!--[\s\S]*?--&gt;)/g, class: 'comment' },
                { regex: /&lt;(!?[A-Za-z0-9-]+)( ?\/?&gt;)/g, class: openTag },
                { regex: /&lt;(!?[A-Za-z0-9-]+)((?:(?!&lt;|&gt;)[\s\S])*)(\/?&gt;)/g, class: highlightHtmlTagDef },
                { regex: /&lt;\/([a-zA-Z0-9-]+)&gt;/g, class: closeTag },
                { regex: /(&lt;\/?)/g, class: 'symbol' },
                { regex: /(\/?&gt;)/g, class: 'symbol' },
                { regex: /(".*?"|'.*?')/g, class: 'string' },
            ]
        },
        css: {
            patterns: cssPatterns
        },
        rust: {
            patterns: [
                { regex: /(".*?")/g, class: 'string' },
                { regex: /(\/\/.*|\/\*[\s\S]*?\*\/)/g, class: 'comment' },
                { regex: /\b(fn|let|mut|if|else|for|in|return|mod|use|pub|crate|enum|struct|match)\b/g, class: 'keyword' },
                { regex: /\b(\d+(\.\d+)?)\b/g, class: 'number' },
                { regex: /[:;,\+\-\*\/=><!&|\(\)\{\}\[\]\.]/g, class: 'operator' }
            ]
        },
        csharp: {
            patterns: [
                { regex: /(".*?")/g, class: 'string' },
                { regex: /(\/\/.*|\/\*[\s\S]*?\*\/)/g, class: 'comment' },
                { regex: /\b(public|class|static|void|string|int|for|if|else|return|using|namespace|new|this|Console|System)\b/g, class: 'keyword' },
                { regex: /\b(\d+(\.\d+)?)\b/g, class: 'number' },
                { regex: /[\+\-\*\/=><!&|\(\)\{\}\[\]\.]/g, class: 'operator' }
            ]
        },
        markdown: {
            patterns: [
                { regex: /(`[^`]+`)/g, class: 'string' },
                { regex: /(```[\s\S]*?```)/g, class: 'comment' },
                { regex: /(^#+.*)/g, class: 'heading' },
                { regex: /\*\*([^\*]+)\*\*/g, class: 'markdown-bold' },
                { regex: /\*([^\*]+)\*/g, class: 'markdown-italic' },
                { regex: /(\[.*?\]\s*\([^\)]+\))/g, class: 'link' }
            ]
        },
        // Plain text, such as prompts or prose, is shown without highlighting.
        text: {
            patterns: []
        },
        default: {
            patterns: [
                { regex: /(".*?"|'.*?')/g, class: 'string' },
                { regex: /(\/\/.*|#.*|--.*|\/\*[\s\S]*?\*\/)/g, class: 'comment' },
                { regex: /\b(\d+(\.\d+)?)\b/g, class: 'number' },
            ]
        }
    };

    /**
     * Applies syntax highlighting to a given code string based on language-specific rules.
     * The function iterates and builds the highlighted string, avoiding nested replacements.
     * @param {string} codeString The raw code text to highlight.
     * @param {string} languageName The name of the language to use for highlighting.
     * @returns {string} The HTML string with syntax highlighting applied.
     */
    const entity = /&(?:[a-z]+|#\d+|#x[0-9a-f]+);/iy;
    function highlightCode(safeCode, languageName) {
        const langRules = languages[languageName] || languages.default;
        let result = '';
        let lastIndex = 0;
        const patterns = langRules.patterns;
        while (lastIndex < safeCode.length) {
            // An escaped character (&amp; &lt; &gt; ...) is one character to the patterns: a pattern that matches
            // only part of it, such as an operator matching its "&", would split it and show its text.
            entity.lastIndex = lastIndex;
            const entityMatch = entity.exec(safeCode);
            let bestMatch = null;
            let bestPattern = null;
            for (const pattern of patterns) {
                // Sticky matching only tries the current position instead of scanning the rest of the code for a match.
                if (!pattern.sticky) {
                    pattern.sticky = new RegExp(pattern.regex.source, pattern.regex.flags.replace('g', '') + 'y');
                }
                pattern.sticky.lastIndex = lastIndex;
                const match = pattern.sticky.exec(safeCode);
                if (match) {
                    if (!bestMatch || match[0].length > bestMatch[0].length) {
                        bestMatch = match;
                        bestPattern = pattern;
                    }
                }
            }
            if (entityMatch && (!bestMatch || bestMatch[0].length < entityMatch[0].length)) {
                // Highlighted as the pattern that matched its start would be, kept whole
                const css = bestPattern && typeof bestPattern.class === 'string' ? bestPattern.class : '';
                result += css ? `<span class="${css}">${entityMatch[0]}</span>` : entityMatch[0];
                lastIndex += entityMatch[0].length;
            } else if (bestMatch) {
                if (typeof bestPattern.class === 'function') {
                    result += bestPattern.class(bestPattern.regex, bestMatch[0]);
                } else {
                    result += `<span class="${bestPattern.class}">${bestMatch[0]}</span>`;
                }
                lastIndex = bestMatch.index + bestMatch[0].length;
            } else {
                result += safeCode[lastIndex];
                lastIndex++;
            }
        }

        return result;
    }
    const template = `
<label class="d-flex align-center"><span></span><webui-icon icon="circle_copy" shade="tri" fill title="Copy Code" style="height:1rem"></webui-icon></label>
<pre>
<code></code>
</pre>`;
    webui.define('webui-code', {
        preload: 'icon',
        constructor() {
            const t = this;
            const code = t.innerHTML;
            t.innerHTML = '';
            t._template = webui.create('div', { html: template });
            t._label = t._template.querySelector('label > span');
            t._copy = t._template.querySelector('label > webui-icon');
            t._pre = t._template.querySelector('pre');
            t._code = t._template.querySelector('code');
            t._copy.addEventListener('click', async ev => {
                ev.stopPropagation();
                ev.preventDefault();
                // Copy the stored value, not the rendered text, which loses tabs and surrounding whitespace.
                webui.copyToClipboard(t.value);
                return false;
            });
            t._code.innerHTML = highlightCode(webui.trimLinePreTabs(code.trim()), t.lang || t.language || t.getAttribute('lang') || t.getAttribute('language'));
        },
        attr: ['language', 'lang', 'label', 'lines', 'nocopy', 'src'],
        attrChanged(property, value) {
            const t = this;
            switch (property) {
                case 'label':
                    t._label.innerHTML = value;
                    t.applyLabelDisplay();
                    break;
                case 'language':
                case 'lang':
                    webui.removeClass(t._code, 'language-');
                    t._pre.removeAttribute('languagetag');
                    if (value) {
                        t._pre.setAttribute('languagetag', value);
                        t._code.classList.add(`language-${webui.toSnake(value.replace(/[ ]+/g, '-'), '-')}`);
                    }
                    // Code already shown is highlighted again for its new language.
                    if (t._value !== undefined) t.setValue(t._value);
                    break;
                case 'lines':
                    t._code.style.height = value ? `calc((${value} * var(--line-height)) + (2 * var(--padding)))` : '';
                    t._code.style.maxHeight = t._code.style.height;
                    break;
                case 'nocopy':
                    if (value === null || value === 'undefined') {
                        t._copy.style.display = '';
                    } else {
                        t._copy.style.display = 'none';
                    }
                    t.applyLabelDisplay();
                    break;
                case 'src':
                    t.loadFromSrc();
                    break;
            }
        },
        loadFromSrc() {
            const t = this;
            const src = t.src;
            if (!src) return;
            webui.fetchWithCache(src, false).then(content => {
                // A file asked for since then is the one to show.
                if (t.src === src) t.setValue(content);
            }).catch(ex => {
                if (t.src === src) t.setValue(`Failed to load file ${src}: ${ex}`);
            });
        },
        props: {
            'value': {
                // Values set with setValue are kept exactly. Code written inside the tag reads back from its text.
                get() { return this._value !== undefined ? this._value : webui.getDefined(this._code.textContent, ''); },
                set(v) { this.setValue(v); }
            }
        },
        setValue(value) {
            const t = this;
            if (value === undefined) {
                value = '';
            }
            if (typeof value !== 'string') {
                value = JSON.stringify(value, null, 2);
            }
            t._value = value;
            value = webui.escapeCode(value);
            t._code.innerHTML = highlightCode(webui.trimLinePreTabs(value.trim()), t.lang || t.language || t.getAttribute('lang') || t.getAttribute('language'));
        },
        applyLabelDisplay() {
            const t = this;
            const nocopy = t.hasAttribute('nocopy') && t.getAttribute('nocopy') !== 'undefined';
            if (t._label.innerHTML || !nocopy) {
                t.classList.remove('hide-label');
            } else {
                t.classList.add('hide-label');
            }
        },
        connected() {
            const t = this;
            while (t._template.childNodes.length > 0) {
                t.appendChild(t._template.childNodes[0]);
            }
        }
    });
}