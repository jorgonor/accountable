// Dashboard placeholder. The real dashboard — line chart, bar chart, pipeline
// visual, recent activity and follow-ups — is T5 (docs/tickets/t5-dashboard-recycle-bin.md).

import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export function DashboardPage() {
  return (
    <div className="page">
      <PageHeader title="Dashboard" subtitle="How sales are going at a glance." />
      <EmptyState message="The dashboard is not built yet. It arrives in the next step of the build." />
    </div>
  );
}