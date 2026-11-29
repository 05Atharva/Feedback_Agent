import { Suspense, lazy } from "react";
import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { LoadingState } from "./components/states";
import { ToastProvider } from "./components/Toast";

const BudgetsPage = lazy(() => import("./pages/BudgetsPage"));
const CategoriesPage = lazy(() => import("./pages/CategoriesPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const TransactionsPage = lazy(() => import("./pages/TransactionsPage"));

export default function App() {
  return (
    <ToastProvider>
      <Layout>
        <Suspense fallback={<LoadingState />}>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/categories" element={<CategoriesPage />} />
            <Route path="/budgets" element={<BudgetsPage />} />
            <Route
              path="*"
              element={
                <div className="card p-10 text-center">
                  <h1 className="page-title">Page not found</h1>
                  <p className="mt-2 text-sm text-slate-600">
                    The page you are looking for does not exist.
                  </p>
                </div>
              }
            />
          </Routes>
        </Suspense>
      </Layout>
    </ToastProvider>
  );
}
