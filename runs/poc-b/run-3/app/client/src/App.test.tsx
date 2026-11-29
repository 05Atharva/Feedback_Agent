import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { api } from './api/client';
import App from './App';

describe('App shell', () => {
  beforeEach(() => {
    vi.spyOn(api, 'summary').mockResolvedValue({ month: '2026-03', incomeCents: 0, expenseCents: 0, netCents: 0, byCategory: [], budgets: [] });
    vi.spyOn(api, 'trend').mockResolvedValue([]);
    vi.spyOn(api, 'budgets').mockResolvedValue([]);
    vi.spyOn(api, 'categories').mockResolvedValue([]);
    vi.spyOn(api, 'transactions').mockResolvedValue({ data: [], page: 1, pageSize: 20, total: 0 });
  });
  afterEach(() => vi.restoreAllMocks());

  it('has one nav with the four links and marks the active page', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );
    const nav = screen.getByTestId('nav');
    for (const name of ['Dashboard', 'Transactions', 'Categories', 'Budgets']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByTestId('nav')).toEqual([nav]);

    await userEvent.click(screen.getByRole('link', { name: 'Transactions' }));
    expect(await screen.findByRole('heading', { name: 'Transactions' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Transactions' })).toHaveAttribute('aria-current', 'page');
  });

  it('renders a not-found page for unknown routes', () => {
    render(
      <MemoryRouter initialEntries={['/nope']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
