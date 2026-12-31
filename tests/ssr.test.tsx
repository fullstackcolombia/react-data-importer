import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DataImporter } from '../src';

const { layoutEffect } = vi.hoisted(() => ({ layoutEffect: vi.fn() }));
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useLayoutEffect: layoutEffect,
}));

const render = () => renderToString(<DataImporter fields={[]} onComplete={() => {}} />);

describe('server rendering', () => {
  it('renders without a DOM', () => {
    expect(typeof window).toBe('undefined');
    expect(render()).toContain('rdi-root');
  });

  it('does not use layout effects, which React 18 warns about', () => {
    render();
    expect(layoutEffect).not.toHaveBeenCalled();
  });
});
