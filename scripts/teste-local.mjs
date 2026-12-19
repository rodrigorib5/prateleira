// Teste de ponta a ponta contra o Supabase local (supabase start) e o app (npm run build && vite preview --port 5191).
// Simula o casal em dois celulares. Usa a internet de verdade para BrasilAPI e Open Library.
// Uso: APP=http://localhost:5191/prateleira/ node scripts/teste-local.mjs <pasta-das-capturas>
import { chromium, devices } from 'playwright'
import { readFileSync } from 'node:fs'

const APP = process.env.APP ?? 'http://localhost:5190/prateleira/'
const out = process.argv[2] ?? '.'
const erros = []
const problemas = []
const sufixo = Date.now().toString(36)
const confere = (ok, msg) => {
  if (!ok) problemas.push(msg)
  console.log(ok ? '  ok ' : '  FALHOU ', msg)
}

const b = await chromium.launch()
const shot = async (p, nome, inteira = false) => {
  // espera as imagens visíveis carregarem e o fade terminar
  await p.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 8000 }).catch(() => {})
  await p.waitForTimeout(450)
  return p.screenshot({ path: `${out}/${nome}.png`, fullPage: inteira })
}

async function pessoa(email, esquema = 'light') {
  const ctx = await b.newContext({ ...devices['iPhone 13'], colorScheme: esquema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => erros.push(`${email} pageerror: ${e.message}`))
  p.on('console', (m) => {
    if (m.type() === 'error') erros.push(`${email} console: ${m.text()}`)
    if (process.env.DEBUG && ['warning', 'error'].includes(m.type())) console.log('  [aviso]', email.slice(0, 5), m.text().slice(0, 300))
  })
  await p.goto(APP)
  await p.getByRole('button', { name: 'Primeira vez aqui? Criar conta' }).click()
  await p.getByLabel('Seu e-mail').fill(email)
  await p.getByLabel('Escolha uma senha').fill('senha-teste-123')
  await p.getByRole('button', { name: 'Criar conta', exact: true }).click()
  await p.getByPlaceholder('Seu nome ou apelido').waitFor()
  return { ctx, p }
}

// Entrada
{
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'pt-BR' })
  const p = await ctx.newPage()
  await p.goto(APP)
  await p.getByLabel('Senha', { exact: true }).waitFor()
  await shot(p, '00-entrar')
  await ctx.close()
}

console.log('Rodrigo cria o acervo')
const R = await pessoa(`rodrigo-${sufixo}@teste.local`)
await R.p.getByPlaceholder('Seu nome ou apelido').fill('Rodrigo')
await R.p.getByRole('button', { name: 'Começar nosso acervo' }).click()
await R.p.getByRole('navigation', { name: 'Principal' }).waitFor()
await R.p.getByText('nenhum').waitFor()
await shot(R.p, '01-acervo-vazio')

console.log('Casa: sala com uma estante')
await R.p.getByRole('navigation').getByRole('button', { name: 'casa' }).click()
await shot(R.p, '02-casa-vazia')
await R.p.getByRole('button', { name: 'criar o primeiro cômodo' }).click()
await R.p.getByLabel('Nome do novo cômodo').fill('Sala')
await R.p.getByRole('button', { name: 'criar', exact: true }).click()
await R.p.getByRole('button', { name: 'nova estante em sala' }).click()
await R.p.getByText('1ª prateleira').waitFor()
await R.p.getByRole('button', { name: 'prateleira', exact: true }).click()
await R.p.getByText('2ª prateleira').waitFor()
await R.p.getByLabel('Nome do novo cômodo').fill('Escritório')
await R.p.getByRole('button', { name: 'criar', exact: true }).click()
await R.p.getByRole('button', { name: 'pronto' }).click()

console.log('Cadastro por ISBN digitado')
await R.p.getByRole('button', { name: 'Cadastrar livro' }).click()
await R.p.getByText('não deu para abrir a câmera', { exact: false }).or(R.p.getByText('Sem permissão', { exact: false })).first().waitFor({ timeout: 15000 }).catch(() => {})
await R.p.getByLabel('Digitar o ISBN').fill('978-85-359-1484-9')
await R.p.getByRole('button', { name: 'buscar', exact: true }).click()
await R.p.getByLabel('título', { exact: true }).waitFor({ timeout: 20000 })
confere((await R.p.getByLabel('título', { exact: true }).inputValue()) === '1984', 'ISBN 9788535914849 trouxe "1984" da BrasilAPI')
confere((await R.p.getByLabel('resumo').inputValue()).length > 80, 'cadastro de 1984 veio com resumo')
await R.p.getByRole('button', { name: /vai para/ }).click()
await R.p.getByRole('button', { name: '1ª prateleira' }).click()
await shot(R.p, '03-cadastro-revisar')
await R.p.getByRole('button', { name: 'salvar no acervo' }).click()
await R.p.getByText('salvo:').first().waitFor()
const lugar1984 = await R.p.evaluate(async () => {
  const db = await new Promise((r) => { const q = indexedDB.open('prateleira'); q.onsuccess = () => r(q.result) })
  const livros = await new Promise((r) => { const q = db.transaction('livros').objectStore('livros').getAll(); q.onsuccess = () => r(q.result) })
  return livros.find((l) => l.titulo === '1984')?.lugar_id ?? null
})
confere(!!lugar1984, 'lugar escolhido na barra "vai para" vale para o livro em revisão')

console.log('Cadastro pela foto (código de barras na foto)')
await R.p.getByRole('tab', { name: 'foto' }).click()
{
  // compõe uma "foto": código de barras com margem branca, como na contracapa
  const pg = await b.newPage({ viewport: { width: 900, height: 700 } })
  const png = readFileSync(new URL('./fixtures/codigo-sapiens.png', import.meta.url)).toString('base64')
  await pg.setContent(`<body style="margin:0;background:#e8e4da;display:grid;place-items:center;height:100vh"><div style="background:#fff;padding:40px 60px"><img src="data:image/png;base64,${png}" style="display:block;width:520px"><p style="font:20px sans-serif;text-align:center;margin:8px 0 0">ISBN 978-85-254-3218-6</p></div></body>`)
  const foto = await pg.screenshot({ type: 'jpeg', quality: 85 })
  await pg.close()
  await R.p.locator('input[type=file]').first().setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: foto })
}
await R.p.getByLabel('título', { exact: true }).waitFor({ timeout: 30000 })
confere((await R.p.getByLabel('título', { exact: true }).inputValue()).startsWith('Sapiens'), 'foto com código de barras achou "Sapiens"')
confere(await R.p.locator('form img[alt^="Capa de"]').first().getAttribute('src').then((s) => !s?.startsWith('blob:')), 'foto da contracapa não vira capa')
confere(/wikip|humanidade|homo|harari/i.test(await R.p.getByLabel('resumo').inputValue()), 'Sapiens ganhou resumo da Wikipédia')
await R.p.getByRole('button', { name: 'salvar no acervo' }).click()
await R.p.getByText('salvo:').first().waitFor()

console.log('Cadastro por busca de título')
await R.p.getByRole('tab', { name: 'busca' }).click()
await R.p.getByLabel('título, autor ou isbn').fill('dom casmurro machado')
const primeiro = R.p.locator('ul li button').first()
await primeiro.waitFor({ timeout: 25000 })
await shot(R.p, '04-cadastro-busca')
await primeiro.click()
await R.p.getByLabel('título', { exact: true }).waitFor({ timeout: 15000 })
confere((await R.p.getByLabel('resumo').inputValue()).length > 80, 'Dom Casmurro (busca) veio com resumo')
await R.p.getByRole('button', { name: 'salvar no acervo' }).click()
await R.p.getByText('salvo:').first().waitFor()

console.log('Cadastro à mão')
await R.p.getByRole('tab', { name: 'à mão' }).click()
await R.p.getByLabel('título', { exact: true }).fill('Caderno de receitas da vó')
await R.p.getByLabel('autoria').fill('Lurdes Ribeiro')
await R.p.getByRole('button', { name: 'salvar no acervo' }).click()
await R.p.getByText('salvo:').first().waitFor()

console.log('Repetido é detectado')
await R.p.getByRole('tab', { name: 'código' }).click()
await R.p.getByLabel('Digitar o ISBN').fill('9788535914849')
await R.p.getByRole('button', { name: 'buscar', exact: true }).click()
await R.p.getByText('vocês já têm este livro.').waitFor({ timeout: 20000 })
await shot(R.p, '05-repetido')
await R.p.getByRole('button', { name: 'pular' }).click()
await R.p.getByRole('button', { name: 'Voltar ao acervo' }).click()

console.log('Acervo e busca')
await R.p.getByRole('navigation').getByRole('button', { name: 'acervo' }).click()
await R.p.getByText('4 livros').first().waitFor()
await R.p.waitForTimeout(1500)
await shot(R.p, '06-acervo')
await R.p.getByLabel('Buscar no acervo').fill('orwell')
confere(await R.p.getByText('1 livro para “orwell”').isVisible(), 'busca por autor sem acento acha 1984')
await R.p.getByLabel('Buscar no acervo').fill('9788535932690')
await R.p.getByText('não está no acervo.').waitFor()
await shot(R.p, '07-nao-esta')
await R.p.getByLabel('Limpar busca').click()

console.log('Ficha: emprestar, leitura')
await R.p.getByRole('button', { name: /^Capa de 1984|^1984/ }).first().click()
await R.p.getByText('onde está').waitFor()
await R.p.waitForTimeout(700)
await shot(R.p, '08-livro')
confere(await R.p.getByRole('region', { name: 'Resumo' }).isVisible(), 'ficha mostra o resumo')
{
  const src = await R.p.locator('main img[alt^="Capa de"]').first().getAttribute('src')
  confere(!!src && /amazon|google|openlibrary/.test(src), `ficha tem capa real (${src?.slice(0, 50)})`)
}
await R.p.getByRole('button', { name: 'emprestar', exact: true }).click()
await R.p.getByLabel('para quem').fill('Bia Souza')
await R.p.getByLabel(/whatsapp/).fill('(11) 98765-4321')
await R.p.getByRole('dialog').getByRole('button', { name: 'emprestar' }).click()
await R.p.getByText('com bia souza').waitFor()
const href = await R.p.getByRole('link', { name: 'cobrar' }).getAttribute('href')
confere(href?.startsWith('https://wa.me/5511987654321?text=') && decodeURIComponent(href).includes('1984'), 'link de cobrança do WhatsApp com DDI e título')
await R.p.getByRole('group', { name: 'Sua leitura' }).getByRole('button', { name: 'lendo' }).click()
await R.p.getByRole('button', { name: '4 de 5' }).click()
await R.p.waitForTimeout(400)
await R.p.locator('.tela-por-cima').last().evaluate((el) => el.scrollTo(0, 0))
await R.p.waitForTimeout(300)
await shot(R.p, '09-livro-emprestado')
await R.p.getByRole('group', { name: 'Sua leitura' }).evaluate((el) => el.scrollIntoView({ block: 'center' }))
await R.p.waitForTimeout(300)
await shot(R.p, '09b-livro-leitura')
await R.p.getByRole('button', { name: 'Voltar', exact: true }).click()

console.log('Convite')
await R.p.getByRole('navigation').getByRole('button', { name: 'nós' }).click()
await R.p.getByLabel(/^Código [A-Z0-9] /).waitFor()
const convite = (await R.p.getByLabel(/^Código [A-Z0-9] /).getAttribute('aria-label')).replace(/Código |\s/g, '')
await shot(R.p, '10-nos')
console.log('  convite', convite)

console.log('Ana entra (modo escuro) e vê o acervo')
const A = await pessoa(`ana-${sufixo}@teste.local`, 'dark')
await A.p.getByPlaceholder('Seu nome ou apelido').fill('Ana')
await A.p.getByRole('button', { name: 'Tenho um código de convite' }).click()
await A.p.getByLabel('Código de convite').fill(convite)
await A.p.getByRole('button', { name: 'Entrar no acervo' }).click()
await A.p.getByRole('navigation', { name: 'Principal' }).waitFor()
await A.p.getByText('4 livros').first().waitFor({ timeout: 15000 })
await A.p.waitForTimeout(1500)
await shot(A.p, '11-acervo-escuro')
await A.p.getByRole('navigation').getByRole('button', { name: 'casa' }).click()
await A.p.waitForTimeout(800)
await shot(A.p, '12-casa-escuro', true)

console.log('Ana recebe o livro de volta; Rodrigo vê em tempo real')
await A.p.getByRole('navigation').getByRole('button', { name: /emprestados/ }).click()
await A.p.getByText('bia souza').waitFor()
await shot(A.p, '13-emprestados-escuro')
await R.p.getByRole('navigation').getByRole('button', { name: /emprestados/ }).click()
await R.p.getByText('bia souza').waitFor()
await A.p.getByRole('button', { name: 'voltou' }).click()
await R.p.getByText('todos os livros estão em casa').waitFor({ timeout: 10000 }).then(
  () => confere(true, 'devolução da Ana apareceu no Rodrigo em tempo real'),
  () => confere(false, 'devolução da Ana apareceu no Rodrigo em tempo real'),
)
await shot(R.p, '14-emprestados-historico')

console.log('Ana cadastra sem internet; chega quando volta')
await A.ctx.setOffline(true)
await A.p.getByRole('button', { name: 'Cadastrar livro' }).click()
await A.p.getByRole('tab', { name: 'à mão' }).click()
await A.p.getByLabel('título', { exact: true }).fill('Livro comprado no sebo')
await A.p.getByRole('button', { name: 'salvar no acervo' }).click()
await A.p.getByText('salvo:').first().waitFor()
await A.p.getByRole('button', { name: 'Voltar ao acervo' }).click()
await A.p.getByRole('navigation').getByRole('button', { name: 'acervo' }).click()
await A.p.getByText('5 livros').first().waitFor()
await shot(A.p, '15-offline-escuro')
await A.ctx.setOffline(false)
await A.p.evaluate(() => window.dispatchEvent(new Event('online')))
await R.p.getByRole('navigation').getByRole('button', { name: 'acervo' }).click()
await R.p.getByText('5 livros').first().waitFor({ timeout: 15000 }).then(
  () => confere(true, 'livro cadastrado offline chegou no outro aparelho'),
  () => confere(false, 'livro cadastrado offline chegou no outro aparelho'),
)

console.log('Leitura da Ana aparece para o Rodrigo')
await A.p.getByRole('button', { name: /^Capa de 1984|^1984/ }).first().click()
await A.p.getByRole('group', { name: 'Sua leitura' }).getByRole('button', { name: 'quero ler' }).click()
await R.p.getByRole('button', { name: /^Capa de 1984|^1984/ }).first().click()
await R.p.getByText('quero ler', { exact: true }).last().waitFor({ timeout: 10000 }).then(
  () => confere(true, 'leitura da Ana visível na ficha do Rodrigo'),
  () => confere(false, 'leitura da Ana visível na ficha do Rodrigo'),
)
await R.p.getByRole('button', { name: 'Voltar', exact: true }).click()

console.log('Computador')
{
  const st = await R.ctx.storageState()
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'pt-BR', storageState: st })
  const p = await ctx.newPage()
  await p.goto(APP)
  await p.getByText('5 livros').first().waitFor({ timeout: 20000 })
  await p.waitForTimeout(1500)
  await shot(p, 'desktop')
  await ctx.close()
}

console.log('Abre sem internet (do cache)')
await R.p.reload()
await R.p.getByText('5 livros').first().waitFor()
await R.ctx.setOffline(true)
await R.p.reload()
await R.p.getByText('5 livros').first().waitFor({ timeout: 15000 }).then(
  () => confere(true, 'app abre offline com o acervo local'),
  () => confere(false, 'app abre offline com o acervo local'),
)
await shot(R.p, 'mobile')
await R.ctx.setOffline(false)

await b.close()
const relevantes = erros.filter((e) => !/WebSocket|ERR_INTERNET_DISCONNECTED|Failed to fetch|net::ERR|404|openlibrary/.test(e))
console.log('\nERROS DE CONSOLE:', relevantes.length ? '\n' + relevantes.join('\n') : 'nenhum')
console.log('PROBLEMAS:', problemas.length ? '\n' + problemas.join('\n') : 'nenhum')
process.exit(problemas.length || relevantes.length ? 1 : 0)
