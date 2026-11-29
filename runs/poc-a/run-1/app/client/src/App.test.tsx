import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { categories, mockFetch } from './test-utils';

function renderAt(route: string) {
  mockFetch((url) => {
    if (url.pathname === '/api/categories') return { body: categories };
    if (url.pathname === '/api/summary/trend') return { body: [] };
    if (url.pathname === '/api/summary') {
      return { body: { month: '2026-03', incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [] } };
    }
    if (url.pathname === '/api/transactions') return { body: { data: [], page: 1, pageSize: 20, total: 0 } };
    if (url.pathname === '/api/budgets') return { body: [] };
    return undefined;
  });
  return render(
    <MemoryRouter initialEntries={[route]}>
      <App />
    </MemoryRouter>,
  );
}

describe('App shell', () => {
  it('has a nav with the four named links and marks the active page', async () => {
    renderAt('/categories');
    const nav = screen.getByTestId('nav');
    for (const name of ['Dashboard', 'Transactions', 'Categories', 'Budgets']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
    }
    expect(within(nav).getByRole('link', { name: 'Categories' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
    expect(await screen.findByRole('heading', { name: 'Categories', level: 1 }, { timeout: 5000 })).toBeInTheDocument();
  });

  it('navigates between pages', { timeout: 15000 }, async () => {
    renderAt('/');
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { name: 'Dashboard', level: 1 }, { timeout: 5000 })).toBeInTheDocument();
    await user.click(within(screen.getByTestId('nav')).getByRole('link', { name: 'Budgets' }));
    expect(await screen.findByRole('heading', { name: 'Budgets', level: 1 }, { timeout: 5000 })).toBeInTheDocument();
    await user.click(within(screen.getByTestId('nav')).getByRole('link', { name: 'Transactions' }));
    expect(await screen.findByRole('heading', { name: 'Transactions', level: 1 }, { timeout: 5000 })).toBeInTheDocument();
  });

  it('renders a not-found page for unknown routes', async () => {
    renderAt('/nope');
    expect(await screen.findByRole('heading', { name: 'Page not found' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
  });

  it('opens and closes the mobile menu', async () => {
    renderAt('/');
    const user = userEvent.setup();
    const open = screen.getByRole('button', { name: 'Open menu' });
    expect(open).toHaveAttribute('aria-expanded', 'false');
    await user.click(open);
    expect(open).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(open).toHaveAttribute('aria-expanded', 'false');
  });
});
