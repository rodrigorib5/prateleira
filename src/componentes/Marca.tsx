/** Marca da Prateleira: quatro lombadas numa prateleira, as duas do meio nas cores do casal. */
export function Marca({ tamanho = 48 }: { tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" fill="#f5f5f2" />
      <rect x="7" y="9" width="8" height="31" fill="#121212" />
      <rect x="16" y="15" width="7" height="25" fill="#2347d6" />
      <rect x="24" y="12" width="7" height="28" fill="#0b8048" />
      <rect x="32.5" y="18" width="8" height="22" fill="#f5f5f2" stroke="#121212" strokeWidth="1.5" />
      <rect x="5" y="40" width="38" height="3" fill="#121212" />
    </svg>
  )
}
