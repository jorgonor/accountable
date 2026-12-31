// One pipeline column: stage header with count + totals, a droppable list of
// deal cards, and an "Add deal" button that starts a new deal at this stage.
//
// Between the cards are drop separators (see styles.css): a 12px-high drop
// zone before the first card, between each pair of cards, and after the last
// card. Dropping on a separator inserts at that exact position. Without them
// the only spacing was the flex gap, which belonged to the column handler
// (append to the end), so aiming between two cards usually hit a card
// instead and inserted before it. Hovering a card highlights the separator
// before it, which is where a drop on that card would land.

import { Fragment, useEffect, useState } from 'react';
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
    currency?: string;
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
    currency = 'USD',
}: PipelineColumnProps) {
    // Insertion point currently hovered (separator index), for highlighting
    // the separator a drop would land on. Visual feedback only, like the
    // board's drag-over stage: the drop index itself is passed explicitly
    // by the drop handlers below.
    const [hoverDropIndex, setHoverDropIndex] = useState<number | null>(null);

    useEffect(() => {
        if (dragged === null) setHoverDropIndex(null);
    }, [dragged]);

    const handleCardDragOver = (cardStage: DealStage, index: number) => {
        // Dropping on a card inserts before it, so highlight that separator.
        setHoverDropIndex(index);
        onCardDragOver(cardStage, index);
    };

    const handleCardDrop = (cardStage: DealStage, index: number) => {
        setHoverDropIndex(null);
        onCardDrop(cardStage, index);
    };

    const renderSeparator = (index: number) => (
        <div
            key={`separator-${index}`}
            data-testid={`pipeline-drop-separator-${stage}-${index}`}
            className={`pipeline-drop-separator${hoverDropIndex === index ? ' pipeline-drop-separator-active' : ''}`}
            aria-hidden="true"
            onDragOver={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setHoverDropIndex(index);
                onCardDragOver(stage, index);
            }}
            onDrop={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setHoverDropIndex(null);
                onCardDrop(stage, index);
            }}
        />
    );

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
                    {formatMoney(totalValue, currency)} value
                </span>
                <span className="pipeline-total">
                    {formatMoney(totalExpected, currency)} expected
                </span>
            </div>

            <div
                data-testid={`pipeline-column-deals-${stage}`}
                className={`pipeline-column-deals${isDraggingOver ? ' pipeline-column-dragover' : ''}${dragged !== null ? ' pipeline-column-dragging' : ''}`}
                role="rowgroup"
                onDragOver={(event) => {
                    onColumnDragOver(event, stage);
                    // Cards and separators stop propagation, so reaching here
                    // means the pointer is on the column background itself,
                    // which appends to the end of the column.
                    if (event.target === event.currentTarget) {
                        setHoverDropIndex(deals.length);
                    }
                }}
                onDragLeave={(event) => {
                    const related = event.relatedTarget as Node | null;
                    if (!related || !event.currentTarget.contains(related)) {
                        setHoverDropIndex(null);
                    }
                }}
                onDragEnd={onDragEnd}
                onDrop={() => {
                    setHoverDropIndex(null);
                    onColumnDrop();
                }}
            >
                {deals.map((deal, index) => (
                    <Fragment key={deal.id}>
                        {renderSeparator(index)}
                        <DealCard
                            deal={deal}
                            index={index}
                            isDragging={dragged === deal.id}
                            onDragStart={onDragStart}
                            onCardDragOver={handleCardDragOver}
                            onCardDrop={handleCardDrop}
                            onNextStage={onNextStage}
                        />
                    </Fragment>
                ))}
                {deals.length === 0 ? (
                    <>
                        {renderSeparator(0)}
                        <div className="pipeline-column-empty">
                            Drop a deal here, or add one below.
                        </div>
                    </>
                ) : (
                    renderSeparator(deals.length)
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

function formatMoney(cents: number, currency: string = 'USD'): string {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        maximumFractionDigits: 2,
    }).format(cents / 100);
}
