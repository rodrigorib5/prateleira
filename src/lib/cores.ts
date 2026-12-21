/** A cor de cada pessoa da casa (vaga 1 a 8), como valor de CSS: use em style={{ color }} ou style={{ background }}. */
export const corPessoa = (slot: number) => `var(--v${((Math.max(1, slot) - 1) % 8) + 1})`
