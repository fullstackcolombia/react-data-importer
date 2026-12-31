// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DataImporter } from '../src';

afterEach(cleanup);

describe('<DataImporter>', () => {
  it('keeps its own class next to the one it receives', () => {
    const { container } = render(
      <DataImporter className="mine" fields={[]} onComplete={() => {}} />,
    );
    expect(container.querySelector('.rdi-root.mine')).not.toBeNull();
  });
});
