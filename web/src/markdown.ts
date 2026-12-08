// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * The model's Markdown as HTML for the page. Nothing the model or a data source wrote can run or load
 * anything: raw HTML is shown as text, images become links, and links go only to http(s) and mail
 * addresses, opening in a new tab. Citations ([1], [2, 3]) become chips that name their source.
 */
import { Marked } from "marked";

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

function safeHref(href: string): string | undefined {
  try {
    const url = new URL(href, "https://invalid.invalid/");
    if (url.origin === "https://invalid.invalid") return undefined;
    return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

const marked = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    html({ text }) {
      return escapeHtml(text);
    },
    link({ href, title, tokens }) {
      const inner = this.parser.parseInline(tokens);
      const safe = safeHref(href);
      if (!safe) return inner;
      const titled = title ? ` title="${escapeHtml(title)}"` : "";
      return `<a href="${escapeHtml(safe)}"${titled} target="_blank" rel="noopener noreferrer">${inner}</a>`;
    },
    image({ href, text }) {
      const safe = safeHref(href);
      return safe
        ? `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${escapeHtml(text || safe)}</a>`
        : escapeHtml(text);
    },
  },
});

/** Citation brackets of an answer numbered for people: [1], [2, 3]. */
const CITATION = /\[(\d+(?:\s*,\s*\d+)*)\]/g;
/** Private-use characters that mark a citation while the Markdown is parsed; no text holds them. */
const OPEN = String.fromCharCode(0xe000);
const CLOSE = String.fromCharCode(0xe001);
const MARKED = new RegExp(`${OPEN}([\\d,\\s]+)${CLOSE}`, "g");

/** `markdown` as safe HTML; with `cite`, its numbered citations as chips. */
export function renderMarkdown(markdown: string, { cite = false }: { cite?: boolean } = {}): string {
  const text = cite ? markdown.replace(CITATION, (_, group: string) => `${OPEN}${group}${CLOSE}`) : markdown;
  let html = marked.parse(text, { async: false }) as string;
  // An answer's tables (with `cite`) each get a button that saves them as CSV; the click is handled by the turn.
  html = cite
    ? html
        .replaceAll(
          "<table>",
          '<div class="table-block"><button type="button" class="table-csv" data-csv title="Save this table as a CSV file, for a spreadsheet">CSV</button><div class="table-wrap"><table>',
        )
        .replaceAll("</table>", "</table></div></div>")
    : html.replaceAll("<table>", '<div class="table-wrap"><table>').replaceAll("</table>", "</table></div>");
  if (cite)
    html = html.replace(MARKED, (_, group: string) =>
      group
        .split(",")
        .map((n) => n.trim())
        .filter(Boolean)
        .map((n) => `<button type="button" class="cite" data-cite="${n}">${n}</button>`)
        .join(""),
    );
  return html;
}

/** A table as CSV text: each cell's text, without the citation chips in it, quoted when it must be. */
export function tableCsv(table: HTMLTableElement): string {
  const cell = (element: Element) => {
    const copy = element.cloneNode(true) as Element;
    for (const chip of copy.querySelectorAll(".cite")) chip.remove();
    const text = (copy.textContent ?? "").replace(/\s+/g, " ").trim();
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [...table.rows].map((row) => [...row.cells].map(cell).join(",")).join("\r\n");
}

/** Save `text` as a file named `name`, from the page. */
export function download(name: string, text: string, type: string): void {
  // A byte-order mark lets spreadsheet apps read the file as UTF-8 (the rupee sign, accented names).
  const url = URL.createObjectURL(new Blob(["\ufeff", text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
