// A single deal card on the pipeline board: draggable, with value, probability,
// a late flag when the deal is still open after its expected close date, and a
// "next stage" right-arrow button as a mouse/keyboard alternative to drag-and-drop.

import { useState } from 'react';
import type { DragEvent } from 'react';
import type { Deal, DealStage } from '../../types';
import { isDealLate } from '../../lib/deals';
import { formatCurrency, formatDate, formatPercent } from '../../lib/format';
import { Badge, stageTone } from '../Badge';

interface DealCardProps {
    deal: Deal;
    index: number;
    isDragging: boolean;
    onDragStart: (dealId: number, sourceStage: DealStage) => void;
    onCardDragOver: (stage: DealStage, index: number) => void;
    onCardDrop: (stage: DealStage, index: number) => void;
    onNextStage: (deal: Deal) => void;
}

export function DealCard({
    deal,
    index,
    isDragging,
    onDragStart,
    onCardDragOver,
    onCardDrop,
    onNextStage,
}: DealCardProps) {
    const late = isDealLate(deal);
    const [nextStageDisabled, setNextStageDisabled] = useState(false);

    const handleDragStart = () => {
        onDragStart(deal.id, deal.stage);
    };

    const handleDragOver = (event: DragEvent) => {
        event.preventDefault();
        event.stopPropagation();
        onCardDragOver(deal.stage, index);
    };

    const handleDrop = (event: DragEvent) => {
        event.stopPropagation();
        onCardDrop(deal.stage, index);
    };

    const handleNextStage = async () => {
        setNextStageDisabled(true);
        try {
            await onNextStage(deal);
        } finally {
            setNextStageDisabled(false);
        }
    };

    const canAdvance = deal.stage !== 'lost';

    return (
        <div
            className={`pipeline-card${late ? ' pipeline-card-late' : ''}${isDragging ? ' pipeline-card-dragging' : ''}`}
            data-testid={`deal-card-${deal.id}`}
            data-stage={deal.stage}
            draggable={true}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={() => {}}
            onDrop={handleDrop}
            role="row"
            tabIndex={0}
            aria-roledescription="deal card"
            aria-label={`${deal.name}, ${formatCurrency(deal.value_cents, deal.currency ?? 'USD')}, ${formatPercent(deal.probability)} probability of close, ${stageLabel(deal.stage)}${late ? ', late' : ''}`}
        >
            <div className="pipeline-card-head">
                <h3 className="pipeline-card-name">{deal.name}</h3>
                {late && (
                    <span
                        className="pipeline-card-late-flag"
                        aria-label="Late deal"
                    >
                        Late
                    </span>
                )}
            </div>

            <div className="pipeline-card-body">
                <div className="pipeline-card-value">
                    <span className="pipeline-card-label">Value</span>
                    <span
                        className="pipeline-card-value-money"
                        aria-label={formatCurrency(
                            deal.value_cents,
                            deal.currency ?? 'USD',
                        )}
                    >
                        {formatCurrency(
                            deal.value_cents,
                            deal.currency ?? 'USD',
                        )}
                    </span>
                </div>
                <div className="pipeline-card-probability">
                    <span className="pipeline-card-label">Probability</span>
                    <span
                        className="pipeline-card-value-money"
                        aria-label={formatPercent(deal.probability)}
                    >
                        {formatPercent(deal.probability)}
                    </span>
                </div>
                {deal.expected_close_date && (
                    <div className="pipeline-card-close">
                        <span className="pipeline-card-label">
                            Expected close
                        </span>
                        <span className="pipeline-card-value-date">
                            {formatDate(deal.expected_close_date)}
                        </span>
                    </div>
                )}
            </div>

            <div className="pipeline-card-foot">
                <Badge tone={stageTone(deal.stage)}>
                    {stageLabel(deal.stage)}
                </Badge>
                <button
                    type="button"
                    className="button pipeline-next-stage"
                    onClick={handleNextStage}
                    disabled={!canAdvance || nextStageDisabled}
                    aria-label={`Move ${deal.name} to next stage`}
                    aria-disabled={!canAdvance || nextStageDisabled}
                >
                    &rarr;
                </button>
            </div>
        </div>
    );
}

function stageLabel(stage: DealStage): string {
    return stage.charAt(0).toUpperCase() + stage.slice(1);
}
