import { describe, expect, it } from 'vitest';
import * as server from '../src/server';

describe('server entry', () => {
  it('offers the engine without the component', () => {
    expect(Object.keys(server).sort()).toEqual([
      'DataImporterError',
      'parseFile',
      'suggestMapping',
      'toCsv',
      'validateRows',
    ]);
  });
});
