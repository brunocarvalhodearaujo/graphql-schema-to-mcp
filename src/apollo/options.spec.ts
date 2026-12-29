/**
 * Testes de validação de opções do plugin Apollo — contrato 006-external-httpserver.
 * Fonte de verdade: contracts/external-httpserver-plugin.md ("Assinatura") e data-model.md § 1
 * (`ApolloMcpPluginOptions.httpServer` OBRIGATÓRIO; remoção de `port`/`DEFAULT_MCP_PORT`;
 * `ResolvedApolloMcpOptions` adensado), com a ordem determinística de research D5:
 *   forma do objeto → rejeição explícita de `port` presente → `httpServer` obrigatório e
 *   instanceof http.Server → serverName/serverVersion/context como hoje.
 *
 * ⚠️ TDD vermelho por design (T002): esta suíte falha até T003/T004 — as chamadas usam o helper
 * `invalid()` (cast único e documentado) para que a vermelhidade venha das ASSERÇÕES EM TEMPO DE
 * EXECUÇÃO (comportamento), não de erros de compilação; a rejeição em compile-time do campo tipado
 * é garantia complementar (TS excess-property check) e não é exercitável no runtime do jest. Nenhum
 * import de `@apollo/server` aqui.
 */

import http from 'node:http'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { apolloMcpPlugin } from './plugin'
import { validateApolloMcpOptions } from './options'

/** Versão real do pacote — o default de `serverVersion` deve espelhar este valor. */
const packageVersion = (
  JSON.parse(readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8')) as {
    version: string
  }
).version

/** Prefixo canônico do envelope visível ao cliente (src/errors.ts). */
const ENVELOPE_PREFIX = '[graphql-schema-to-mcp] SCHEMA_ERROR:'

/** Servidor HTTP real, JÁ criado e nunca listado — o plugin nunca deve tocar seu ciclo de vida. */
function makeServer (): http.Server {
  return http.createServer()
}

/** Executa `fn` capturando o erro lançado (o helper de validação lança síncrono). */
function captureThrow (fn: () => unknown): Error {
  try {
    fn()
  } catch (error) {
    return error as Error
  }
  throw new Error('captureThrow: função deveria ter lançado mas não lançou')
}

/** Valida que `error` segue o envelope canônico com o campo indicado. */
function expectCanonicalFieldError (error: unknown, field: string): void {
  expect(error).toBeInstanceOf(Error)
  const message = (error as Error).message
  expect(message.startsWith(ENVELOPE_PREFIX)).toBe(true)
  expect(message).toContain(`| field=${field}`)
  // Regra do envelope: saída sempre em uma única linha, sem internals de processo.
  expect(message.includes('\n')).toBe(false)
  expect(message.includes('Error:')).toBe(false)
}

/**
 * Escape hatch de tipo para os testes dos caminhos vermelhos (TDD vermelho por design): shapes
 * inválidos intencionais e opções "vindas de JS sem tipos" alimentam o validador/fábrica via este
 * helper. O cast vive aqui uma única vez — asserções `as` em object literals são proibidas pelo
 * Standard Style (@typescript-eslint/consistent-type-assertions); Princípio V exige documentar o
 * override num ponto único e legível.
 */
const invalid = (options: unknown): never => options as never

describe('validateApolloMcpOptions — httpServer obrigatório (data-model § 1)', () => {
  it('(a) options ausentes (undefined) ⇒ falha síncrona canônica com field=httpServer', () => {
    expectCanonicalFieldError(captureThrow(() => validateApolloMcpOptions(undefined)), 'httpServer')
  })

  it('(a) options nulas ou objeto vazio ⇒ mesma rejeição canônica (nenhum modo de serviço implícito)', () => {
    expectCanonicalFieldError(captureThrow(() => validateApolloMcpOptions(null)), 'httpServer')
    expectCanonicalFieldError(captureThrow(() => validateApolloMcpOptions(invalid({}))), 'httpServer')
  })

  it('(a) factory sem httpServer lança no instante da chamada — antes de qualquer efeito (G1)', () => {
    const server = makeServer()
    try {
      expect(() => apolloMcpPlugin()).toThrow(
        /\[graphql-schema-to-mcp\] SCHEMA_ERROR:.+\| field=httpServer/
      )
      // Evidência de ausência de efeito: nada foi aberto/vinculado por essa chamada.
      expect(server.listening).toBe(false)
    } finally {
      server.close()
    }
  })

  it.each<[string, unknown]>([
    ['string', 'http'],
    ['objeto plano', {}],
    ['classe arbitrária (mesmo com listen())', new (class NotAServer {
      listen (): void {
        return undefined
      }
    })()],
    ['número', 8080],
    ['array', []]
  ])('httpServer não-instância-de-http.Server (%s) ⇒ rejeição canônica com field=httpServer', (_label, invalidValue) => {
    expectCanonicalFieldError(
      captureThrow(() => validateApolloMcpOptions(invalid({ httpServer: invalidValue }))),
      'httpServer'
    )
  })

  it('httpServer real (criado, nunca listado) é aceitado — o plugin não toca seu ciclo de vida', () => {
    const server = makeServer()
    try {
      const resolved = validateApolloMcpOptions(invalid({ httpServer: server }))
      // Snapshot adensado (data-model § 1): só defaults/validação; sem port e sem o servidor.
      expect(resolved).toEqual({
        serverName: 'graphql-schema-to-mcp',
        serverVersion: packageVersion,
        context: undefined
      })
      expect('port' in resolved).toBe(false)
      expect('httpServer' in resolved).toBe(false)
      // Invariante § 5.1/FR-002: validação não vincula nem fecha o servidor do chamador.
      expect(server.listening).toBe(false)
    } finally {
      server.close()
    }
  })
})

describe('validateApolloMcpOptions — remoção determinística de port (FR-006, Q1=opção C)', () => {
  it('(c) `{ port: 3001 }` explícito em JS sem tipos ⇒ canônico com field=port e mensagem acionável', () => {
    const error = captureThrow(() => validateApolloMcpOptions(invalid({ port: 3001 })))
    expectCanonicalFieldError(error, 'port')
    // Mensagem de migração: aponta para o campo substituto (nenhum fallback que abra porta).
    expect(error.message).toContain('httpServer')
  })

  it('(c) port explícito SEM httpServer válido ⇒ field=port primeiro (ordem de research D5)', () => {
    // A rejeição de `port` presente antecede a checagem de `httpServer` ausente: o diagnóstico
    // aponta exatamente onde o consumidor antigo ainda espera o campo.
    expectCanonicalFieldError(captureThrow(() => validateApolloMcpOptions(invalid({ port: 4010 }))), 'port')
  })

  it('any valor para port presente é rejeitado — inclusive tipos que já eram inválidos antes', () => {
    for (const invalidPort of [0, -1, 65536, 1.5, NaN, Infinity, '3001', null, true]) {
      expectCanonicalFieldError(
        captureThrow(() => validateApolloMcpOptions(invalid({ httpServer: makeServer(), port: invalidPort }))),
        'port'
      )
    }
  })

  it('`port: undefined` explícito é tratado como AUSENTE (não dispara a rejeição de migração)', () => {
    // Presença literal da chave com valor undefined não é "uso do campo removido" — o erro canônico
    // deve apontar httpServer ausente, não port. Pinna a fronteira exata da regra D5(b).
    expectCanonicalFieldError(
      captureThrow(() => validateApolloMcpOptions(invalid({ httpServer: undefined, port: undefined }))),
      'httpServer'
    )
  })

  it('DEFAULT_MCP_PORT não existe mais na superfície pública do módulo', () => {
    // Require deliberado em runtime: examina a superfície de exports do módulo já carregado —
    // um import estático seria hoisted e não provaria a ausência de DEFAULT_MCP_PORT.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const optionsModule = require('./options') as Record<string, unknown>
    expect(optionsModule.DEFAULT_MCP_PORT).toBeUndefined()
  })
})

/**
 * Regressão pinada (T002(d)): as validações de serverName/serverVersion/context permanecem
 * IDÊNTICAS às das features 004/005 — os casos são reproduzidos aqui byte a byte quanto à
 * semântica, agora precedidos de httpServer válido conforme a nova ordem de D5 (a checagem do
 * servidor vem antes; sem ele, field=httpServer mascararia os erros abaixo).
 */
describe('validateApolloMcpOptions — regressão serverName/serverVersion/context (004/005)', () => {
  it('valores explícitos válidos são aceitados e resolvidos sem alteração', () => {
    const resolved = validateApolloMcpOptions(invalid({
      httpServer: makeServer(),
      serverName: 'meu-servidor',
      serverVersion: '9.9.9'
    }))
    expect(resolved).toEqual({
      serverName: 'meu-servidor',
      serverVersion: '9.9.9',
      context: undefined
    })
  })

  it.each([42, null, true, {}])('serverName inválido (%p) lança envelope canônico com field=serverName', (invalidName) => {
    expectCanonicalFieldError(
      captureThrow(() => validateApolloMcpOptions(invalid({ httpServer: makeServer(), serverName: invalidName }))),
      'serverName'
    )
  })

  it('serverName string vazia é inválida (restrição canônica: não vazia)', () => {
    expectCanonicalFieldError(
      captureThrow(() => validateApolloMcpOptions(invalid({ httpServer: makeServer(), serverName: '' }))),
      'serverName'
    )
  })

  it.each([42, null])('serverVersion inválido (%p) lança envelope canônico com field=serverVersion', (invalidVersion) => {
    expectCanonicalFieldError(
      captureThrow(() => validateApolloMcpOptions(invalid({ httpServer: makeServer(), serverVersion: invalidVersion }))),
      'serverVersion'
    )
  })

  it('serverVersion string vazia é inválida (restrição canônica: não vazia)', () => {
    expectCanonicalFieldError(
      captureThrow(() => validateApolloMcpOptions(invalid({ httpServer: makeServer(), serverVersion: '' }))),
      'serverVersion'
    )
  })

  it.each(['3001', [], 'plugin'])(
    'opções que não são um objeto simples (%p) lançam envelope canônico (ordem D5 — antes de tudo)',
    (invalidOptions) => {
      expectCanonicalFieldError(
        captureThrow(() => validateApolloMcpOptions(invalidOptions as never)),
        'options'
      )
    }
  )

  const invalidContexts: Array<[string, unknown]> = [
    ['string', 'texto'],
    ['objeto vazio', {}],
    ['número', 42],
    ['array', []],
    ['null', null]
  ]

  it.each(invalidContexts)(
    'context não-função (%s) ⇒ rejeição síncrona canônica SCHEMA_ERROR com field=context (005 US3)',
    (_label, invalidContext) => {
      expectCanonicalFieldError(
        captureThrow(() => validateApolloMcpOptions(invalid({ httpServer: makeServer(), context: invalidContext }))),
        'context'
      )
    }
  )

  it('apolloMcpPlugin lança no instante da chamada — antes de qualquer efeito (005 US3/G1)', () => {
    // Mesma prova de ausência de efeito usada em plugin.spec.ts: nada foi aberto/vinculado antes
    // do throw, e o servidor do chamador permanece intocado (invariante § 5.1).
    const server = makeServer()
    try {
      expect(() => apolloMcpPlugin(invalid({ httpServer: server, context: 'não-função' }))).toThrow(
        /\[graphql-schema-to-mcp\] SCHEMA_ERROR:.+\| field=context/
      )
      expect(server.listening).toBe(false)
    } finally {
      server.close()
    }
  })

  it('factory válida (function) é aceita e preservada na forma resolvida sem alteração (G-C3)', () => {
    const fn = (): unknown => ({ token: 'ok' })
    expect(validateApolloMcpOptions(invalid({ httpServer: makeServer(), context: fn })).context).toBe(fn)
  })
})

/**
 * Regression guard do caminho até o package.json da raiz: o módulo é carregado em três
 * layouts diferentes (jest ⇒ src/apollo, build principal ⇒ dist/apollo, exemplos ⇒
 * dist-examples/src/apollo), e apenas os dois últimos têm profundidade ≥2 a partir da raiz.
 * A leitura antiga com salto fixo '../..'' quebra no layout dos exemplos; a busca
 * ascendente com limite funciona nos três. Testes abaixo simulam cada cenário via mock.
 */
describe('PACKAGE_VERSION — resolução robusta do package.json da raiz', () => {
  const repoPackageJson = path.resolve(__dirname, '..', '..', 'package.json')

  afterEach(() => {
    jest.resetModules()
    jest.dontMock('node:fs')
  })

  it('sonda os diretórios intermediários antes de alcançar a raiz (caminhos candidatos múltiplos)', () => {
    const readFileSyncMock = jest.fn((file: unknown): string => {
      if (String(file) === repoPackageJson) {
        return '{"name":"graphql-schema-to-mcp","version":"9.8.7-simulado"}'
      }
      throw Object.assign(new Error(`ENOENT: ${String(file)}`), { code: 'ENOENT' })
    })

    jest.resetModules()
    jest.doMock('node:fs', () => ({
      ...jest.requireActual('node:fs'),
      readFileSync: readFileSyncMock
    }))

    // Require deliberado: força a reavaliação do módulo sob o node:fs mockado (jest.doMock acima) —
    // um import estático usaria a instância em cache, sem o fs simulado.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const optionsModule = require('./options') as {
      validateApolloMcpOptions: (options?: unknown) => { serverVersion: string }
    }

    expect(optionsModule.validateApolloMcpOptions(invalid({ httpServer: makeServer() })).serverVersion).toBe('9.8.7-simulado')

    // A busca deve ter sondado os intermediários (src/apollo, src) e só então a raiz —
    // implementação com salto fixo '../..' chamaria readFileSync uma única vez (raiz).
    const tried = readFileSyncMock.mock.calls.map((call) => String(call[0]))
    expect(tried).toContain(path.join(__dirname, 'package.json'))
    expect(tried).toContain(repoPackageJson)
    expect(tried.indexOf(repoPackageJson)).toBeGreaterThan(0)
  })

  it('package.json legível mas sem "version" ⇒ continua a busca e lança erro claro se esgotar', () => {
    jest.resetModules()
    jest.doMock('node:fs', () => ({
      ...jest.requireActual('node:fs'),
      readFileSync: jest.fn((): string => '{"name":"sem-versao"}')
    }))

    // eslint-disable-next-line @typescript-eslint/no-require-imports -- require deliberado: força a reavaliação do módulo sob o node:fs mockado (jest.doMock acima) — um import estático usaria a instância em cache, sem o fs simulado.
    expect(() => require('./options')).toThrow(/package\.json/)
  })
})
