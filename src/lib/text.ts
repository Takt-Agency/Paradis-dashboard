// Comparaison de textes sans accents ni majuscules (« ganvie » trouve « Ganvié »)
export const normalizeText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

/** Le texte contient-il la recherche (insensible aux accents) ? */
export const matches = (query: string, ...fields: (string | undefined)[]) => {
  const q = normalizeText(query)
  return !q || fields.some((f) => f && normalizeText(f).includes(q))
}
