// Equivalente TypeScript de pg_temp.fix_ordinals (migración 113_ajustes_textos.sql).
// Corrige "Septima" → "Séptima" y "Octaba" → "Octava", respetando las tres grafías
// (Capitalizada, minúscula y MAYÚSCULA) y solo como palabra completa.
// \b de JS no entiende acentos: se usan lookarounds Unicode.

const WORD_CHAR = "[\\p{L}\\p{N}_]";
const START = `(?<!${WORD_CHAR})`;
const END = `(?!${WORD_CHAR})`;

const RULES: ReadonlyArray<readonly [RegExp, string]> = [
  ["Septima", "Séptima"],
  ["septima", "séptima"],
  ["SEPTIMA", "SÉPTIMA"],
  ["Octaba", "Octava"],
  ["octaba", "octava"],
  ["OCTABA", "OCTAVA"],
].map(([from, to]) => [new RegExp(`${START}${from}${END}`, "gu"), to] as const);

export function fixSchoolName(text: string): string {
  return RULES.reduce((acc, [re, to]) => acc.replace(re, to), text);
}
