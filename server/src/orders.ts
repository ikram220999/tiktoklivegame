import { dishIds, type DishId } from "./events.js";

function normalizePhrase(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function resolveDish(
  text: string | undefined,
  keywords: Record<DishId, string[]>,
  random: () => number = Math.random,
): DishId {
  const normalizedText = ` ${normalizePhrase(text ?? "")} `;
  const matches = dishIds.flatMap((dish) =>
    keywords[dish]
      .map(normalizePhrase)
      .filter((phrase) => phrase && normalizedText.includes(` ${phrase} `))
      .map((phrase) => ({ dish, length: phrase.length })),
  );
  if (matches.length > 0) {
    matches.sort((left, right) => right.length - left.length);
    return matches[0].dish;
  }
  const fallbackIndex = Math.min(dishIds.length - 1, Math.floor(random() * dishIds.length));
  return dishIds[fallbackIndex];
}
