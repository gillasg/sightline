import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { useApp, type AppState } from '../app/store';
import { AppShell } from './AppShell';

const ORIGINAL_INITIAL_STATE: AppState = { ...useApp.getInitialState() };

function renderWithState(patch: Partial<AppState>, element = createElement(AppShell)): string {
  Object.assign(useApp.getInitialState(), ORIGINAL_INITIAL_STATE, patch);
  useApp.setState({ ...ORIGINAL_INITIAL_STATE, ...patch }, true);
  return renderToStaticMarkup(element);
}

describe('AppShell', () => {
  afterEach(() => {
    Object.assign(useApp.getInitialState(), ORIGINAL_INITIAL_STATE);
    useApp.setState(ORIGINAL_INITIAL_STATE, true);
  });

  it('lands map-first by default with the slim top bar', () => {
    const html = renderToStaticMarkup(createElement(AppShell));
    expect(html).toContain('data-slot="viewport"');
    expect(html).toContain('Sightline');
    expect(html).toContain('Allowed Envelope');
    expect(html).toContain('Concept Designs');
    expect(html).toContain('Laws &amp; Plan');
    expect(html).not.toContain('Print sheet');
    expect(html).not.toContain('Dusk');
  });

  it('renders the 3D Allowed Envelope inspector and floating toolbar when in 3D view', () => {
    const html = renderWithState({ view: '3d', mode: 'allowed', hasEntered3D: true });
    expect(html).toContain('Allowed Envelope');
    expect(html).toContain('Shaping rules');
    expect(html).toContain('2:1 Section Cut');
    expect(html).toContain('Site &amp; Roads');
    expect(html).toContain('data-testid="toolbar-map"');
    expect(html).not.toContain('Pick building');
    expect(html).toContain('Map / Draw');
    expect(html).not.toContain('Draw plot');
    expect(html).toContain('15:00');
  });

  it('renders Concept Designs with Max-Yield Tower, Tune massing, and bottom concept switcher', () => {
    const html = renderWithState({ view: '3d', mode: 'concepts', hasEntered3D: true });
    expect(html).not.toContain('Selected strategy');
    expect(html).toContain('Max-Yield Tower');
    expect(html).not.toContain('Sukhumvit Tower');
    // Details tab first: binding limit, schedule, tuner, plot inputs; checklist sits behind Rules · n/n
    expect(html).toContain('data-testid="binding-limit"');
    expect(html).toContain('data-testid="tab-rules"');
    expect(html).toContain('Plot &amp; road inputs');
    expect(html).toContain('Tune massing');
    expect(html).toContain('Compare');
  });

  it('renders the wall-footprint notice and expand-to-parcel CTA when studying a picked building', () => {
    const html = renderWithState({ view: '3d', mode: 'concepts', hasEntered3D: true, plotFromBuilding: true });
    expect(html).toContain('wall outline (not full lot)');
    expect(html).toContain('Expand to parcel (+5 m)');
  });

  it('renders the docked Laws & Plan drawer organized by the four Bangkok statutes', () => {
    const html = renderWithState({ view: '3d', lawsOpen: true, hasEntered3D: true });
    expect(html).toContain('data-testid="laws-drawer"');
    expect(html).toContain('Bangkok Comprehensive Plan B.E. 2556');
    expect(html).toContain('Ministerial Regulation No. 55');
    expect(html).toContain('Ministerial Regulation No. 33 &amp; 50');
    expect(html).toContain('BMA Building Control Ordinance B.E. 2544');
  });

  it('renders a supplied placeholder inside the viewport slot', () => {
    const html = renderToStaticMarkup(
      createElement(AppShell, { viewport: createElement('span', null, 'placeholder massing') }),
    );
    expect(html).toContain('placeholder massing');
  });
});
