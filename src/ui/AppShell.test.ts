import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AppShell } from './AppShell';

describe('AppShell', () => {
  it('renders the full study shell over an empty viewport slot', () => {
    const html = renderToStaticMarkup(createElement(AppShell));
    expect(html).toContain('data-slot="viewport"');
    expect(html).toContain('Sightline');
    expect(html).toContain('What&#x27;s allowed');
    expect(html).toContain('Sukhumvit Soi 22 car park');
    expect(html).toContain('Rules and sources');
    expect(html).toContain('Legal envelope');
    expect(html).toContain('Rules shaping this building');
    expect(html).toContain('Rule waterfall');
    expect(html).toContain('Section cut');
    expect(html).toContain('15:00');
  });

  it('renders a supplied placeholder inside the viewport slot', () => {
    const html = renderToStaticMarkup(
      createElement(AppShell, { viewport: createElement('span', null, 'placeholder massing') }),
    );
    expect(html).toContain('placeholder massing');
  });
});
