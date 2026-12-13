// Placeholder for the pipeline board (docs/tickets/t3-frontend-core-record-pages.md).
// The real board — columns per stage, drag and drop, totals — is T4.

import { EmptyState } from '../EmptyState';

export function PipelineBoardPlaceholder() {
  return (
    <EmptyState message="The pipeline board is not built yet. It arrives in the next step of the build." />
  );
}