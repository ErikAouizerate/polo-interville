import { LEVELS, type Level } from "./engine/types";

export interface ParsedLine {
  line: number;
  name: string;
  level: Level;
}

export interface ParseError {
  line: number;
  text: string;
  error: string;
}

export function normalizeLevel(raw: string): Level | null {
  const v = raw.trim().toUpperCase().replace(/\s+/g, "").replace("−", "-").replace("–", "-");
  return (LEVELS as readonly string[]).includes(v) ? (v as Level) : null;
}

/**
 * Parses « Nom Niveau » lines. The level is the last token; separators may be
 * spaces, tabs, commas or semicolons. Names may contain spaces.
 */
export function parsePlayerList(text: string): { players: ParsedLine[]; errors: ParseError[] } {
  const players: ParsedLine[] = [];
  const errors: ParseError[] = [];
  const seen = new Set<string>();
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const m = line.match(/^(.*?)[\s,;]+([A-Ca-c]\s?[+\-−–]?)$/);
    const level = m ? normalizeLevel(m[2]!) : null;
    const name = m?.[1]?.trim().replace(/[,;]+$/, "").trim();
    if (!m || !level || !name) {
      errors.push({ line: i + 1, text: line, error: "Format attendu : « Nom Niveau » (ex. Léa A-)" });
      return;
    }
    const key = name.toLowerCase();
    if (seen.has(key)) {
      errors.push({ line: i + 1, text: line, error: "Nom en double dans la liste" });
      return;
    }
    seen.add(key);
    players.push({ line: i + 1, name, level });
  });
  return { players, errors };
}
