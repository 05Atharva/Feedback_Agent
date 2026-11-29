import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Budgets } from './pages/Budgets';
import { Categories } from './pages/Categories';
import { Dashboard } from './pages/Dashboard';
import { Transactions } from './pages/Transactions';
import { PageHeader, EmptyState } from './components/ui';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="transactions" element={<Transactions />} />
        <Route path="categories" element={<Categories />} />
        <Route path="budgets" element={<Budgets />} />
        <Route
          path="*"
          element={
            <>
              <PageHeader title="Page not found" />
              <EmptyState title="We could not find that page" message="Use the navigation to get back on track." />
            </>
          }
        />
      </Route>
    </Routes>
  );
}
