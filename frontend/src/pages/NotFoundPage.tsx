// 404 page for unknown routes.

import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export function NotFoundPage() {
    return (
        <div className="page">
            <PageHeader title="Page not found" />
            <EmptyState
                message="That page does not exist."
                action={
                    <p>
                        <Link to="/">Go to the dashboard</Link>
                    </p>
                }
            />
        </div>
    );
}
