import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { App } from './App';
import { ToastProvider } from './components/Toast';
import { mockApi } from './test/helpers';

afterEach(() => vi.unstubAllGlobals());

function renderApp(route: string) {
  mockApi({
    'GET /api/summary': { month: '2026-03', incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [] },
    'GET /api/summary/trend': [],
    'GET /api/budgets': [],
    'GET /api/categories': [],
    'GET /api/transactions': { data: [], page: 1, pageSize: 20, total: 0 },
  });
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>
        <App />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('App navigation', () => {
  it('exposes the four navigation links inside the nav container', async () => {
    renderApp('/');
    const nav = screen.getByTestId('nav');
    for (const name of ['Dashboard', 'Transactions', 'Categories', 'Budgets']) {
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument();
    }
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' }, { timeout: 8000 })).toBeInTheDocument();
  });

  it('routes between pages', async () => {
    renderApp('/');
    await userEvent.click(within(screen.getByTestId('nav')).getByRole('link', { name: 'Budgets' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Budgets' }, { timeout: 8000 })).toBeInTheDocument();
    expect(within(screen.getByTestId('nav')).getByRole('link', { name: 'Budgets' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows a not-found state for unknown routes', () => {
    renderApp('/nope');
    expect(screen.getByText('Page not found')).toBeInTheDocument();
  });
});
