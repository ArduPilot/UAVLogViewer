// The sidebar's search: a name matches when it has every word that was typed, in any order

export function searchWords(text) {
    return text.toLowerCase().split(/\s+/).filter(Boolean);
}

export function matches(name, words) {
    const lowerCase = name.toLowerCase();
    return words.every((word) => lowerCase.includes(word));
}

// A preset by its whole path, "Attitude/Roll and Pitch", or a folder that has one that matches.
// A preset is a node with messages.
export function isPresetFound(node, path, words) {
    return node.messages
        ? matches(path, words)
        : Object.entries(node).some(([name, child]) =>
              isPresetFound(child, `${path}/${name}`, words),
          );
}

// The text in pieces, { text, matched }, to highlight what was typed. "att.roll" is found in the
// message and in the field, which show apart.
export function matchedParts(text, words) {
    const lowerCase = text.toLowerCase();
    const marks = new Array(text.length).fill(false);
    for (const word of words.flatMap((w) => w.split(/[./]/)).filter(Boolean)) {
        let at = lowerCase.indexOf(word);
        while (at !== -1) {
            marks.fill(true, at, at + word.length);
            at = lowerCase.indexOf(word, at + word.length);
        }
    }
    const parts = [];
    for (const [i, matched] of marks.entries()) {
        if (parts.length === 0 || parts.at(-1).matched !== matched) {
            parts.push({ text: "", matched });
        }
        parts.at(-1).text += text[i];
    }
    return parts;
}
