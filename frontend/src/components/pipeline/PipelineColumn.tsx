// One pipeline column: stage header with count + totals, a droppable list of
// deal cards, and an "Add deal" button that starts a new deal at this stage.

import type { DragEvent } from 'react';
import type { Deal, DealStage } from '../../types';
import { DealCard } from './DealCard';

interface PipelineColumnProps {
    stage: DealStage;
    deals: Deal[];
    totalValue: number;
    totalExpected: number;
    count: number;
    dragged: number | null;
    isDraggingOver: boolean;
    onDragStart: (dealId: number, sourceStage: DealStage) => void;
    onDragEnd: () => void;
    onColumnDragOver: (event: DragEvent, stage: DealStage) => void;
    onColumnDrop: () => void;
    onCardDragOver: (stage: DealStage, index: number) => void;
    onCardDrop: (stage: DealStage, index: number) => void;
    onNextStage: (deal: Deal) => void;
    onAddDeal?: () => void;
}

export function PipelineColumn({
    stage,
    deals,
    totalValue,
    totalExpected,
    count,
    dragged,
    isDraggingOver,
    onDragStart,
    onDragEnd,
    onColumnDragOver,
    onColumnDrop,
    onCardDragOver,
    onCardDrop,
    onNextStage,
    onAddDeal,
}: PipelineColumnProps) {
    return (
        <div
            className="pipeline-column"
            data-testid={`pipeline-column-${stage}`}
            aria-label={stage}
        >
            <div className="pipeline-column-header">
                <h2 className="pipeline-column-title">{stage}</h2>
                <span className="pipeline-column-count">
                    {count} deal{count === 1 ? '' : 's'}
                </span>
            </div>

            <div className="pipeline-column-totals">
                <span className="pipeline-total">
                    {formatMoney(totalValue)} value
                </span>
                <span className="pipeline-total">
                    {formatMoney(totalExpected)} expected
                </span>
            </div>

            <div
                data-testid={`pipeline-column-deals-${stage}`}
                className={`pipeline-column-deals${isDraggingOver ? ' pipeline-column-dragover' : ''}`}
                role="rowgroup"
                onDragOver={(event) => onColumnDragOver(event, stage)}
                onDragEnd={onDragEnd}
                onDrop={onColumnDrop}
            >
                {deals.map((deal, index) => (
                    <DealCard
                        key={deal.id}
                        deal={deal}
                        index={index}
                        isDragging={dragged === deal.id}
                        onDragStart={onDragStart}
                        onCardDragOver={onCardDragOver}
                        onCardDrop={onCardDrop}
                        onNextStage={onNextStage}
                    />
                ))}
                {deals.length === 0 && (
                    <div className="pipeline-column-empty">
                        Drop a deal here, or add one below.
                    </div>
                )}
            </div>

            {onAddDeal && (
                <button
                    type="button"
                    className="button pipeline-add-deal"
                    onClick={onAddDeal}
                    aria-label={`Add a new deal to ${stage}`}
                >
                    + Add deal
                </button>
            )}
        </div>
    );
}

function formatMoney(cents: number): string {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
    }).format(cents / 100);
}
