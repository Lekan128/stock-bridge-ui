/**
 * A name as it's compared, not shown: case, accents, spaces, dashes and dots are ignored, so "IPhone-13", "iphone13"
 * and "iPhone 13" are the same name. The server makes the same comparison where it refuses a second one
 * (ProductGroupService.key, GADGET_SELLERS_PLAN.md §4).
 */
export function normaliseName(name: string): string {
  const folded = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  const plain = folded.replace(/[^\p{L}\p{N}]/gu, '')
  return plain || folded.trim()
}
