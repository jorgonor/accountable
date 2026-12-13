// Recycle bin placeholder. View, restore and purge of soft-deleted records
// is T5 (docs/tickets/t5-dashboard-recycle-bin.md).

import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export function RecycleBinPage() {
  return (
    <div className="page">
      <PageHeader title="Recycle bin" subtitle="Soft-deleted records, ready to restore." />
      <EmptyState message="The recycle bin is not built yet. It arrives in the next step of the build." />
    </div>
  );
}