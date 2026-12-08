// SPDX-License-Identifier: Apache-2.0
/**
 * Short titles for the browser app's sessions. After a session's first answer, its own model names it
 * in a few words from the question and the start of the answer; until then, or when that fails, the
 * question is shortened instead. The titles are the app's own, kept in one private file beside the
 * sessions (the session files are not changed), so the terminal's lists still show the question.
 */
import { join } from "node:path";
import { TITLE_SYSTEM, titlePrompt } from "../agents/prompts.js";
import { complete } from "../agents/recovery.js";
import type { ModelClient, Sampling } from "../contracts/index.js";
import { readPrivate, writePrivate } from "../store/index.js";

/** The file the titles are kept in, in the data directory. */
export const TITLES_FILE = "web-titles.json";

/** How long naming a session may take before the question stands in for the title. */
const TITLE_MS = 30_000;
/** Room for the title, and for a model that reasons a little before it writes. */
const TITLE_TOKENS = 512;
/** The longest title kept, in characters. */
const TITLE_MAX = 60;

/** Words that open a question without saying what it is about. */
const OPENERS =
  /^(?:please|kindly|hey|hi|so|ok(?:ay)?|can you|could you|would you|will you|(?:i want|i'd like|i would like)(?: you)? to(?: know| see| understand| find out)?|help me|tell me|give me|show me|let me know)\b[\s,]*/i;

/**
 * `question` shortened into a title: openers such as "please" or "can you" dropped, cut at the end of
 * its first clause, and at most seven words.
 */
export function shortTitle(question: string): string {
  let text = question.replace(/\s+/g, " ").trim();
  for (let previous = ""; previous !== text; ) {
    previous = text;
    text = text.replace(OPENERS, "");
  }
  // The first clause, when it says enough by itself ("Compare TCS and INFY: returns, ..." -> "Compare TCS and INFY").
  const clause = /^(.+?)[:?!;]|^(.+?\S)\.(?:\s|$)/.exec(text);
  const head = (clause?.[1] ?? clause?.[2])?.trim();
  if (head && head.split(" ").length >= 2) text = head;
  text = text.replace(/[\s.?!:;,]+$/, "");
  const words = text.split(" ");
  if (words.length > 7) text = `${words.slice(0, 7).join(" ")}…`;
  if (!text) return question.trim().slice(0, TITLE_MAX);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The model's reply as a title, or undefined when it is not one: one line, no Markdown or quotes. */
export function cleanTitle(reply: string): string | undefined {
  const line = reply
    .split("\n")
    .map((each) => each.trim())
    .find(Boolean);
  if (!line) return undefined;
  const text = line
    .replace(/^(?:#+\s*|title\s*:\s*|\*+|_+)/i, "")
    .replace(/[*_`]/g, "")
    .replace(/^["'“‘]+|["'”’]+$/g, "")
    .replace(/[\s.]+$/, "")
    .trim();
  if (text.length < 2) return undefined;
  return text.length > TITLE_MAX ? `${text.slice(0, TITLE_MAX - 1).trimEnd()}…` : text;
}

/** A model to name sessions with: its client, and the sampling to ask it with. */
export type TitleModel = { client: ModelClient; sampling: Sampling };

export class Titles {
  private titles: Record<string, string> = {};
  /** Writes go one after another, so a later one never lands before an earlier one. */
  private writing: Promise<void> = Promise.resolve();
  /** Sessions being named now, so one is not named twice at once. */
  private readonly naming = new Set<string>();

  private constructor(private readonly file: string) {}

  /** The titles kept in data directory `home`; none when the file is missing or cannot be read. */
  static async open(home: string): Promise<Titles> {
    const titles = new Titles(join(home, TITLES_FILE));
    try {
      const text = await readPrivate(titles.file);
      const parsed: unknown = text ? JSON.parse(text) : {};
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        for (const [id, title] of Object.entries(parsed)) {
          if (typeof title === "string" && title.trim()) titles.titles[id] = title;
        }
      }
    } catch {
      // A damaged file costs only the titles: the questions stand in for them.
    }
    return titles;
  }

  get(id: string): string | undefined {
    return this.titles[id];
  }

  /** The title to show for session `id` that began with `question`. */
  of(id: string, question: string): string {
    return this.titles[id] ?? shortTitle(question);
  }

  /**
   * Name session `id` from its first question and answer with `model`, unless it has a title; the
   * title, or undefined when the model gave none (the question then stands in, and the next answer
   * tries again).
   */
  async name(
    id: string,
    question: string,
    answer: string | undefined,
    model: TitleModel,
  ): Promise<string | undefined> {
    if (this.titles[id] || this.naming.has(id)) return undefined;
    this.naming.add(id);
    try {
      const reply = await complete(
        model.client,
        {
          system: TITLE_SYSTEM,
          messages: [{ role: "user", text: titlePrompt(question, withoutCitations(answer)) }],
          tools: [],
          maxOutputTokens: TITLE_TOKENS,
          sampling: model.sampling,
        },
        AbortSignal.timeout(TITLE_MS),
      );
      if (reply.error || reply.finish !== "stop") return undefined;
      const title = cleanTitle(reply.text);
      if (!title) return undefined;
      this.titles[id] = title;
      await this.save();
      return title;
    } catch {
      return undefined;
    } finally {
      this.naming.delete(id);
    }
  }

  /** Forget session `id`'s title (the session was deleted). */
  async forget(id: string): Promise<void> {
    if (!(id in this.titles)) return;
    delete this.titles[id];
    await this.save();
  }

  private save(): Promise<void> {
    const text = `${JSON.stringify(this.titles, null, 2)}\n`;
    this.writing = this.writing.then(() => writePrivate(this.file, text)).catch(() => {});
    return this.writing;
  }
}

/** The answer without its evidence ids ([e7], [e3, e9]), which say nothing to a title. */
function withoutCitations(answer: string | undefined): string | undefined {
  return answer?.replace(/\s?\[\s*e\d+(?:\s*[-,;]\s*e\d+)*\s*\]/g, "");
}
