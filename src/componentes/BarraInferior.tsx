import { ArrowLeftRight, House, Library, Plus, Users } from 'lucide-react'

export type Aba = 'acervo' | 'casa' | 'emprestados' | 'nos'

const ABAS: { id: Aba; rotulo: string; Icone: typeof Library }[] = [
  { id: 'acervo', rotulo: 'acervo', Icone: Library },
  { id: 'casa', rotulo: 'casa', Icone: House },
  { id: 'emprestados', rotulo: 'emprestados', Icone: ArrowLeftRight },
  { id: 'nos', rotulo: 'nós', Icone: Users },
]

interface Props {
  aba: Aba
  setAba: (a: Aba) => void
  onCadastrar: () => void
  emprestados: number
}

export function BarraInferior({ aba, setAba, onCadastrar, emprestados }: Props) {
  const botao = (a: (typeof ABAS)[number]) => {
    const ativa = aba === a.id
    return (
      <button
        key={a.id}
        type="button"
        onClick={() => setAba(a.id)}
        aria-current={ativa ? 'page' : undefined}
        className={`relative flex h-full flex-1 flex-col items-center justify-center gap-0.5 text-[12px] font-medium transition-colors ${
          ativa ? 'text-tinta' : 'text-tinta-2'
        }`}
      >
        <a.Icone size={22} strokeWidth={ativa ? 2.25 : 1.75} aria-hidden="true" />
        <span>{a.rotulo}</span>
        {ativa && <span aria-hidden="true" className="absolute top-0 h-[3px] w-8 bg-tinta" />}
        {a.id === 'emprestados' && emprestados > 0 && (
          <span className="absolute top-1.5 left-[calc(50%+6px)] min-w-[18px] bg-fora px-1 text-center text-[11px] leading-[18px] font-semibold text-[#121212]">
            {emprestados}
            <span className="sr-only"> emprestados</span>
          </span>
        )}
      </button>
    )
  }
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-20">
      {/* o fundo desce pela faixa da barra de início do iPhone (e um pouco além, para o "elástico" da rolagem não mostrar livros por baixo) */}
      <div className="pb-seguro relative mx-auto max-w-[640px] border-t border-tinta/90 bg-papel after:absolute after:inset-x-0 after:top-full after:h-40 after:bg-papel sm:border-x">
        <div className="flex h-[64px] items-stretch">
          {ABAS.slice(0, 2).map(botao)}
          <div className="flex flex-1 items-center justify-center">
            <button
              type="button"
              onClick={onCadastrar}
              aria-label="Cadastrar livro"
              className="-mt-5 grid h-14 w-14 place-items-center bg-tinta text-papel shadow-[0_6px_16px_rgb(0_0_0/0.25)] transition-transform active:scale-95"
            >
              <Plus size={28} strokeWidth={2.25} aria-hidden="true" />
            </button>
          </div>
          {ABAS.slice(2).map(botao)}
        </div>
      </div>
    </nav>
  )
}
