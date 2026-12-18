// Pipeline page hosting the Kanban pipeline board (T4).

import { PageHeader } from '../components/PageHeader';
import { PipelineBoard } from '../components/pipeline/PipelineBoard';

export function PipelinePage() {
    return (
        <div className="page">
            <PageHeader
                title="Pipeline"
                subtitle="The deals as cards, one column per stage. Drag to change stage or reorder."
            />
            <PipelineBoard />
        </div>
    );
}
