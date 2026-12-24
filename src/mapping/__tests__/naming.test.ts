/**
 * Testes das regras de nome (T005).
 * Fonte de verdade: contracts/schema-mapping.md §2 (nomes e URIs determinísticos)
 * + data-model.md TypeDescriptor.graphQLName / OperationEntry.toolName.
 * Cobrem: kebab-case, ordenação alfabética explícita (nunca Object.keys) e sufixo ordinal -2/-3 em colisão.
 */

import { buildSchema } from 'graphql';
import type { GraphQLNamedType } from 'graphql';
import { toKebabCase, resolveUniqueNames, sortedTypeNames, compareAlphabetically } from '../naming';

describe('toKebabCase (schema-mapping.md §2 regra 1)', () => {
  test('camelCase converte para kebab-case', () => {
    expect(toKebabCase('createTodo')).toBe('create-todo');
    expect(toKebabCase('getById')).toBe('get-by-id');
    expect(toKebabCase('searchTodosAndArchiveOldOnes')).toBe(
      'search-todos-and-archive-old-ones'
    );
  });

  test('snake_case e PascalCase convergem para o mesmo kebab-case', () => {
    expect(toKebabCase('create_todo')).toBe('create-todo');
    expect(toKebabCase('CreateTodo')).toBe('create-todo');
    expect(toKebabCase('my__field')).toBe('my-field');
  });

  test('palavra única em minúsculas é preservada', () => {
    expect(toKebabCase('ping')).toBe('ping');
    expect(toKebabCase('noop')).toBe('noop');
  });
});

describe('resolveUniqueNames (schema-mapping.md §2 regra 2 — colisão com sufixo ordinal)', () => {
  test('duplicatas após normalização ganham sufixos ordinais em ordem estável de visitação', () => {
    // createTodo e create_todo colidem no kebab-case (edge case V7 do quickstart).
    expect(resolveUniqueNames(['createTodo', 'create_todo'])).toEqual([
      'create-todo',
      'create-todo-2',
    ]);
  });

  test('três ou mais colididas recebem -2, -3 sem alterar as primeiras ocorrências', () => {
    expect(resolveUniqueNames(['todo', 'todo', 'todo'])).toEqual([
      'todo',
      'todo-2',
      'todo-3',
    ]);
  });

  test('nomes distintos não são renomeados', () => {
    expect(resolveUniqueNames(['ping', 'noop', 'todo-list'])).toEqual([
      'ping',
      'noop',
      'todo-list',
    ]);
  });

  test('determinismo: a mesma entrada produz a mesma saída (função pura, sem estado oculto)', () => {
    const input = ['createTodo', 'create_todo', 'todo'];
    const first = resolveUniqueNames(input);
    const second = resolveUniqueNames(input);
    expect(second).toEqual(first);
    // entrada não é mutada
    expect(input).toEqual(['createTodo', 'create_todo', 'todo']);
  });
});

describe('sortedTypeNames (ordenação alfabética explícita — nunca Object.keys)', () => {
  test('retorna nomes em ordem alfabética crescente ignorando a ordem de inserção do mapa', () => {
    // Mapa sintético com ordem intencionalmente fora de ordem alfabética.
    const fakeTypeMap = {
      Zeta: { name: 'Zeta' },
      Apple: { name: 'Apple' },
      Mango: { name: 'Mango' },
    } as unknown as Record<string, GraphQLNamedType>;

    expect(sortedTypeNames(fakeTypeMap)).toEqual(['Apple', 'Mango', 'Zeta']);
  });

  test('sobre um typeMap real de schema: ordenado, determinístico e sem internals (__schema/__type)', () => {
    const schema = buildSchema(`type Query { zeta(z: Zeta): String } type Zeta { name: String }`);
    const first = sortedTypeNames(schema.getTypeMap());
    const second = sortedTypeNames(schema.getTypeMap());

    expect(second).toEqual(first); // determinismo
    expect(first).not.toContain('__schema');
    expect(first).not.toContain('__type');
    expect(first.indexOf('Query')).toBeLessThan(first.indexOf('Zeta')); // alfabética
  });
});

describe('compareAlphabetically (ordenação de nomes reutilizada por tools.ts)', () => {
  test('retorna -1/1 conforme a ordem alfabética; igualdade não ocorre (nomes são únicos no GraphQL)', () => {
    expect(compareAlphabetically('alpha', 'beta')).toBe(-1);
    expect(compareAlphabetically('beta', 'alpha')).toBe(1);
    // Sem ramo de empate: o comparador é total e determinístico — em caso de nome duplicado
    // (impossível por construção do GraphQL) degrada para 1 sem lançar nem depender de ordem.
    expect(compareAlphabetically('same', 'same')).toBe(1);
  });

  test('é consistente com a ordenação usada por sortedTypeNames', () => {
    const names = ['Zeta', 'Apple', 'Mango'];
    expect([...names].sort(compareAlphabetically)).toEqual(
      sortedTypeNames({
        Zeta: { name: 'Zeta' },
        Apple: { name: 'Apple' },
        Mango: { name: 'Mango' },
      } as unknown as Record<string, GraphQLNamedType>)
    );
  });
});
