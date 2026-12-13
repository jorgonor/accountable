// Pipeline page. The board itself is T4 (docs/tickets/t4-pipeline-board.md).

import { PageHeader } from '../components/PageHeader';
import { PipelineBoardPlaceholder } from '../components/pipeline/PipelineBoardPlaceholder';

export function PipelinePage() {
  return (
    <div className="page">
      <PageHeader title="Pipeline" subtitle="The deals as cards, one column per stage." />
      <PipelineBoardPlaceholder />
    </div>
  );
}