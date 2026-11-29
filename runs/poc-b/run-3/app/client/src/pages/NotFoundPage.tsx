import { Link } from 'react-router-dom';
import { Card } from '../components/PageHeader';

export default function NotFoundPage() {
  return (
    <Card className="px-6 py-14 text-center">
      <h1 className="text-2xl font-semibold text-slate-900">Page not found</h1>
      <p className="mt-2 text-sm text-slate-600">The page you are looking for does not exist.</p>
      <Link to="/" className="mt-5 inline-block text-sm font-medium text-accent-700 underline underline-offset-2">
        Back to the overview
      </Link>
    </Card>
  );
}
