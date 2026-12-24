/**
 * Testes de validação de opções do plugin Apollo (Fase 2 — pré-requisito de US1/US2).
 * Fonte de verdade: contracts/apollo-plugin.md ("Assinatura") e data-model.md § 1
 * (campos constrangidos `ApolloMcpPluginOptions.port` / `.serverName` / `.serverVersion`).
 * Nenhum import de `@apollo/server` em nenhum arquivo de `src/` (research D2).
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { validateApolloMcpOptions } from './options';

/** Versão real do pacote — o default de `serverVersion` deve espelhar este valor. */
const packageVersion = (
  JSON.parse(readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8')) as {
    version: string;
  }
).version;

/** Prefixo canônico do envelope visível ao cliente (src/errors.ts). */
const ENVELOPE_PREFIX = '[graphql-schema-to-mcp] SCHEMA_ERROR:';

/** Executa `fn` capturando o erro lançado (o helper de validação lança síncrono). */
function captureThrow(fn: () => unknown): Error {
  try {
    fn();
  } catch (error) {
    return error as Error;
  }
  throw new Error('captureThrow: função deveria ter lançado mas não lançou');
}

/** Valida que `error` segue o envelope canônico com o campo indicado. */
function expectCanonicalFieldError(error: unknown, field: string): void {
  expect(error).toBeInstanceOf(Error);
  const message = (error as Error).message;
  expect(message.startsWith(ENVELOPE_PREFIX)).toBe(true);
  expect(message).toContain(`| field=${field}`);
  // Regra do envelope: saída sempre em uma única linha, sem internals de processo.
  expect(message.includes('\n')).toBe(false);
  expect(message.includes('Error:')).toBe(false);
}

describe('validateApolloMcpOptions — data-model.md § 1', () => {
  it('opções ausentes (undefined) ⇒ defaults documentados resolvidos', () => {
    const resolved = validateApolloMcpOptions(undefined);
    expect(resolved).toEqual({
      port: 3001,
      serverName: 'graphql-schema-to-mcp',
      serverVersion: packageVersion,
    });
  });

  it('objeto vazio ⇒ mesmos defaults (nenhuma opção é obrigatória)', () => {
    const resolved = validateApolloMcpOptions({});
    expect(resolved.port).toBe(3001);
    expect(resolved.serverName).toBe('graphql-schema-to-mcp');
    expect(resolved.serverVersion).toBe(packageVersion);
  });

  it('valores explícitos válidos são aceitados e resolvidos sem alteração', () => {
    const resolved = validateApolloMcpOptions({
      port: 4010,
      serverName: 'meu-servidor',
      serverVersion: '9.9.9',
    });
    expect(resolved).toEqual({
      port: 4010,
      serverName: 'meu-servidor',
      serverVersion: '9.9.9',
    });
  });

  it('port nos extremos da faixa (1 e 65535) é válida', () => {
    expect(validateApolloMcpOptions({ port: 1 }).port).toBe(1);
    expect(validateApolloMcpOptions({ port: 65535 }).port).toBe(65535);
  });

  it.each([0, -1, 65536, 70000, 1.5, NaN, Infinity, '3001', null, true])(
    'port inválido (%p) lança envelope canônico SCHEMA_ERROR com field=port',
    (invalidPort) => {
      expectCanonicalFieldError(
        captureThrow(() => validateApolloMcpOptions({ port: invalidPort as number })),
        'port'
      );
    }
  );

  it.each([42, null, true, {}])('serverName inválido (%p) lança envelope canônico com field=serverName', (invalidName) => {
    expectCanonicalFieldError(
        captureThrow(() => validateApolloMcpOptions({ serverName: invalidName as string })),
        'serverName'
      );
  });

  it('serverName string vazia é inválida (restrição canônica: não vazia)', () => {
    expectCanonicalFieldError(
        captureThrow(() => validateApolloMcpOptions({ serverName: '' })),
        'serverName'
      );
  });

  it.each([42, null])('serverVersion inválido (%p) lança envelope canônico com field=serverVersion', (invalidVersion) => {
    expectCanonicalFieldError(
        captureThrow(() => validateApolloMcpOptions({ serverVersion: invalidVersion as unknown as string })),
        'serverVersion'
      );
  });

  it('serverVersion string vazia é inválida (restrição canônica: não vazia)', () => {
    expectCanonicalFieldError(
        captureThrow(() => validateApolloMcpOptions({ serverVersion: '' })),
        'serverVersion'
      );
  });

  it.each(['3001', [], 'plugin'])(
    'opções que não são um objeto simples (%p) lançam envelope canônico',
    (invalidOptions) => {
      expectCanonicalFieldError(
        captureThrow(() => validateApolloMcpOptions(invalidOptions as never)),
        'options'
      );
    }
  );
});

/**
 * Regression guard do caminho até o package.json da raiz: o módulo é carregado em três
 * layouts diferentes (jest ⇒ src/apollo, build principal ⇒ dist/apollo, exemplos ⇒
 * dist-examples/src/apollo), e apenas os dois últimos têm profundidade ≥2 a partir da raiz.
 * A leitura antiga com salto fixo '../..'' quebra no layout dos exemplos; a busca
 * ascendente com limite funciona nos três. Testes abaixo simulam cada cenário via mock.
 */
describe('PACKAGE_VERSION — resolução robusta do package.json da raiz', () => {
  const repoPackageJson = path.resolve(__dirname, '..', '..', 'package.json');

  afterEach(() => {
    jest.resetModules();
    jest.dontMock('node:fs');
  });

  it('sonda os diretórios intermediários antes de alcançar a raiz (caminhos candidatos múltiplos)', () => {
    const readFileSyncMock = jest.fn((file: unknown): string => {
      if (String(file) === repoPackageJson) {
        return '{"name":"graphql-schema-to-mcp","version":"9.8.7-simulado"}';
      }
      throw Object.assign(new Error(`ENOENT: ${String(file)}`), { code: 'ENOENT' });
    });

    jest.resetModules();
    jest.doMock('node:fs', () => ({
      ...jest.requireActual('node:fs'),
      readFileSync: readFileSyncMock,
    }));

    const optionsModule = require('./options') as {
      validateApolloMcpOptions(options?: unknown): { serverVersion: string };
    };

    expect(optionsModule.validateApolloMcpOptions(undefined).serverVersion).toBe('9.8.7-simulado');

    // A busca deve ter sondado os intermediários (src/apollo, src) e só então a raiz —
    // implementação com salto fixo '../..' chamaria readFileSync uma única vez (raiz).
    const tried = readFileSyncMock.mock.calls.map((call) => String(call[0]));
    expect(tried).toContain(path.join(__dirname, 'package.json'));
    expect(tried).toContain(repoPackageJson);
    expect(tried.indexOf(repoPackageJson)).toBeGreaterThan(0);
  });

  it('package.json legível mas sem "version" ⇒ continua a busca e lança erro claro se esgotar', () => {
    jest.resetModules();
    jest.doMock('node:fs', () => ({
      ...jest.requireActual('node:fs'),
      readFileSync: jest.fn((): string => '{"name":"sem-versao"}'),
    }));

    expect(() => require('./options')).toThrow(/package\.json/);
  });
});
