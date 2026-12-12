// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';

const policy = (side: 'A' | 'B') => within(screen.getByRole('region', { name: `Policy ${side}` }));

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

describe('App', () => {
  it('loads the example with one policy stuck and one recovering', () => {
    render(<App />);
    expect(policy('A').getByRole('heading', { name: 'Stays down' })).toBeTruthy();
    expect(policy('B').getByRole('heading', { name: 'Recovers' })).toBeTruthy();
  });

  it('switches examples and marks the active one', () => {
    render(<App />);
    const button = screen.getByRole('button', { name: 'No retries at all' });
    fireEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(policy('A').getByRole('heading', { name: 'Recovers' })).toBeTruthy();
  });

  it('reruns when traffic is above capacity', async () => {
    render(<App />);
    fireEvent.change(screen.getByRole('slider', { name: 'Traffic' }), { target: { value: '300' } });
    expect(await policy('B').findByRole('heading', { name: 'Too small' })).toBeTruthy();
    expect(document.querySelector('.note')!.textContent).toBe('Your own setup.');
  });

  it('explains a damaged shared link', () => {
    window.location.hash = '#s=broken';
    render(<App />);
    expect(screen.getByRole('alert').textContent).toMatch(/damaged/);
  });
});
