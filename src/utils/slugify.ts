export function slugify(input: string): string {
  // Accents off first, as the API does: "Inzu Café" is inzu-cafe, not inzu-caf.
  return input
    .trim()
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
