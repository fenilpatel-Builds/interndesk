/**
 * Shared smart formatting helpers for Document Body & Terms textareas.
 * Supports toggling bold (**text**), italic (*text*), highlight (==text==),
 * bullet lists, text alignment/normalization, structured blocks, links, and placeholders
 * without accumulating duplicate markdown markers.
 */

export interface TextEditResult {
  nextText: string;
  selectionStart: number;
  selectionEnd: number;
}

/**
 * Resolves the active selection range, or expands to the word under the cursor
 * when no explicit range is selected and expansion is requested.
 */
function resolveTargetRange(
  value: string,
  selStart: number,
  selEnd: number,
  expandToWord: boolean = true
): { start: number; end: number; selected: string } {
  if (selStart !== selEnd) {
    return {
      start: selStart,
      end: selEnd,
      selected: value.slice(selStart, selEnd),
    };
  }

  if (expandToWord && value.length > 0) {
    let start = selStart;
    let end = selEnd;
    while (start > 0 && !/\s/.test(value[start - 1])) start--;
    while (end < value.length && !/\s/.test(value[end])) end++;
    if (end > start) {
      return {
        start,
        end,
        selected: value.slice(start, end),
      };
    }
  }

  return { start: selStart, end: selEnd, selected: "" };
}

/**
 * Toggles a balanced inline markdown marker (e.g. **bold**, *italic*, ==highlight==)
 * on the selected text or word under cursor. Prevents stacked markers like ****text****.
 */
export function toggleInlineWrap(
  value: string,
  selStart: number,
  selEnd: number,
  marker: "**" | "*" | "==",
  placeholderText: string
): TextEditResult {
  const { start, end, selected } = resolveTargetRange(value, selStart, selEnd, true);

  if (!selected) {
    const inserted = `${marker}${placeholderText}${marker}`;
    const nextText = value.slice(0, start) + inserted + value.slice(end);
    return {
      nextText,
      selectionStart: start + marker.length,
      selectionEnd: start + marker.length + placeholderText.length,
    };
  }

  const len = marker.length;
  const hasOuter =
    start >= len &&
    end + len <= value.length &&
    value.slice(start - len, start) === marker &&
    value.slice(end, end + len) === marker;

  if (hasOuter) {
    const nextText = value.slice(0, start - len) + selected + value.slice(end + len);
    return {
      nextText,
      selectionStart: start - len,
      selectionEnd: start - len + selected.length,
    };
  }

  // Strip excessive leading/trailing matching markers inside selection before toggling
  const trimmedSelected = selected.trim();
  const leadingSpaces = selected.slice(0, selected.indexOf(trimmedSelected));
  const trailingSpaces = selected.slice(selected.indexOf(trimmedSelected) + trimmedSelected.length);

  if (
    trimmedSelected.length > len * 2 &&
    trimmedSelected.startsWith(marker) &&
    trimmedSelected.endsWith(marker) &&
    // Avoid mistaking single * inside **bold** when toggling *italic*
    !(marker === "*" && trimmedSelected.startsWith("**") && trimmedSelected.endsWith("**"))
  ) {
    const unwrapped = trimmedSelected.slice(len, trimmedSelected.length - len);
    const replacement = `${leadingSpaces}${unwrapped}${trailingSpaces}`;
    const nextText = value.slice(0, start) + replacement + value.slice(end);
    return {
      nextText,
      selectionStart: start + leadingSpaces.length,
      selectionEnd: start + leadingSpaces.length + unwrapped.length,
    };
  }

  const wrapped = `${leadingSpaces}${marker}${trimmedSelected}${marker}${trailingSpaces}`;
  const nextText = value.slice(0, start) + wrapped + value.slice(end);
  return {
    nextText,
    selectionStart: start + leadingSpaces.length,
    selectionEnd: start + leadingSpaces.length + marker.length * 2 + trimmedSelected.length,
  };
}

/**
 * Toggles bullet prefixes (`• `) across selected lines or inserts a new bullet line at cursor.
 */
export function toggleBulletLines(
  value: string,
  selStart: number,
  selEnd: number
): TextEditResult {
  if (selStart === selEnd) {
    const lineStart = value.lastIndexOf("\n", Math.max(0, selStart - 1)) + 1;
    const lineEndIdx = value.indexOf("\n", selStart);
    const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
    const currentLine = value.slice(lineStart, lineEnd);

    if (/^\s*[•\-]\s*/.test(currentLine)) {
      const cleaned = currentLine.replace(/^\s*[•\-]\s*/, "");
      const nextText = value.slice(0, lineStart) + cleaned + value.slice(lineEnd);
      const pos = Math.max(lineStart, lineStart + cleaned.length);
      return { nextText, selectionStart: pos, selectionEnd: pos };
    }

    if (currentLine.trim().length > 0) {
      const bulleted = `• ${currentLine.trimStart()}`;
      const nextText = value.slice(0, lineStart) + bulleted + value.slice(lineEnd);
      const pos = lineStart + bulleted.length;
      return { nextText, selectionStart: pos, selectionEnd: pos };
    }

    const insertion = "• ";
    const nextText = value.slice(0, selStart) + insertion + value.slice(selEnd);
    return {
      nextText,
      selectionStart: selStart + insertion.length,
      selectionEnd: selStart + insertion.length,
    };
  }

  const blockStart = value.lastIndexOf("\n", Math.max(0, selStart - 1)) + 1;
  const blockEndIdx = value.indexOf("\n", selEnd);
  const blockEnd = blockEndIdx === -1 ? value.length : blockEndIdx;
  const lines = value.slice(blockStart, blockEnd).split("\n");
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  const allBulleted = nonEmpty.length > 0 && nonEmpty.every((l) => /^\s*[•\-]\s+/.test(l));

  const transformed = lines
    .map((l) => {
      if (!l.trim()) return l;
      if (allBulleted) return l.replace(/^\s*[•\-]\s+/, "");
      return /^\s*[•\-]\s+/.test(l) ? l : `• ${l.trimStart()}`;
    })
    .join("\n");

  const nextText = value.slice(0, blockStart) + transformed + value.slice(blockEnd);
  return {
    nextText,
    selectionStart: blockStart,
    selectionEnd: blockStart + transformed.length,
  };
}

/**
 * Cleanly normalizes spacing and paragraph alignment across the letter body.
 */
export function normalizeBodyFormatting(value: string): TextEditResult {
  const cleaned = value
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return {
    nextText: cleaned,
    selectionStart: cleaned.length,
    selectionEnd: cleaned.length,
  };
}

/**
 * Inserts a raw snippet (like a schedule block, URL, or {{placeholder}}) at the current cursor.
 */
export function insertSnippetAtCursor(
  value: string,
  selStart: number,
  selEnd: number,
  snippet: string
): TextEditResult {
  const nextText = value.slice(0, selStart) + snippet + value.slice(selEnd);
  const pos = selStart + snippet.length;
  return {
    nextText,
    selectionStart: pos,
    selectionEnd: pos,
  };
}
