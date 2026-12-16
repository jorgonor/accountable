// Pipeline board: one Kanban column per stage, deals as cards you can drag
// between/within columns. Drag-and-drop with a mouse/keyboard fallback
// ("next stage" right-arrow button). Board and column totals update immediately
// on every move. Card-order persistence after refresh is deferred (T4 risk
// decision); deals.position is reindexed on every drop and sent to the backend.

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DragEvent } from 'react';
import { api } from '../../lib/api';
import { useResource } from '../../lib/hooks';
import {
  DEAL_STAGES,
  STAGE_DEFAULT_PROBABILITY,
  stageLabel,
} from '../../lib/constants';
import { formatCurrency } from '../../lib/format';
import { useToast } from '../Toast';
import type { Deal, DealStage } from '../../types';
import { PipelineColumn } from './PipelineColumn';
import { DealForm } from '../forms/DealForm';

const CLAMP_MIN = 0;
const CLAMP_MAX = 100;

// Expected revenue for one deal: value x probability / 100, in cents.
function expectedRevenueCents(deal: Deal): number {
  return Math.round((deal.value_cents * deal.probability) / 100);
}

function clampProbability(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(CLAMP_MAX, Math.max(CLAMP_MIN, Math.round(value)));
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Something went wrong.';
}

function emptyColumns(): Record<DealStage, Deal[]> {
  const result: Record<DealStage, Deal[]> = {} as Record<DealStage, Deal[]>;
  for (const stage of DEAL_STAGES) result[stage] = [];
  return result;
}

export function PipelineBoard() {
  const toast = useToast();
  const pipeline = useResource(() => api.pipeline.list(), []);
  const organizations = useResource(() => api.organizations.list(), []);

  // Single source of truth for the board. Starts from the fetched data and is
  // updated optimistically on every move so totals reflect immediately.
  const [columns, setColumns] = useState<Record<DealStage, Deal[]>>(() => emptyColumns());

  useEffect(() => {
    if (pipeline.data) {
      const next: Record<DealStage, Deal[]> = {} as Record<DealStage, Deal[]>;
      for (const stage of DEAL_STAGES) next[stage] = [];
      for (const column of pipeline.data.columns) {
        next[column.stage as DealStage] = [...column.deals];
      }
      setColumns(next);
    }
  }, [pipeline.data]);

  const columnTotals = useMemo(
    () =>
      Object.fromEntries(
        DEAL_STAGES.map((stage) => {
          const deals = columns[stage];
          const value = deals.reduce((sum, d) => sum + d.value_cents, 0);
          const expected = deals.reduce((sum, d) => sum + expectedRevenueCents(d), 0);
          return [stage, { value, expected, count: deals.length }] as const;
        }),
      ),
    [columns],
  );

  const boardTotalValue = useMemo(
    () => DEAL_STAGES.reduce((sum, s) => sum + columnTotals[s].value, 0),
    [columnTotals],
  );
  const boardTotalExpected = useMemo(
    () => DEAL_STAGES.reduce((sum, s) => sum + columnTotals[s].expected, 0),
    [columnTotals],
  );

  // Drag-and-drop state.
  const [dragged, setDragged] = useState<{ dealId: number; sourceStage: DealStage } | null>(
    null,
  );
  // Where the dragged card would be inserted: { stage, index } or null.
  const [hoverTarget, setHoverTarget] = useState<{ stage: DealStage; index: number } | null>(
    null,
  );

  const setHover = useCallback(
    (stage: DealStage | null, index: number | null) => {
      setHoverTarget(stage === null || index === null ? null : { stage, index });
    },
    [],
  );

  // Add-deal form state.
  const [addFormOpen, setAddFormOpen] = useState(false);
  const [addingStage, setAddingStage] = useState<DealStage>('new');

  const reindexColumn = useCallback((deals: Deal[]): Deal[] => {
    return deals.map((deal, i) => ({ ...deal, position: i + 1 }));
  }, []);

  const reindexAll = useCallback(
    (next: Record<DealStage, Deal[]>): Record<DealStage, Deal[]> => {
      const result: Record<DealStage, Deal[]> = {} as Record<DealStage, Deal[]>;
      for (const stage of DEAL_STAGES) {
        result[stage] = reindexColumn(next[stage]);
      }
      return result;
    },
    [reindexColumn],
  );

  const moveDeal = useCallback(
    async (
      dealId: number,
      sourceStage: DealStage,
      targetStage: DealStage,
      targetIndex: number,
      nextProbability?: number,
    ) => {
      const next = reindexAll({ ...columns });
      const sourceCol = next[sourceStage];
      const dealIndex = sourceCol.findIndex((d) => d.id === dealId);
      if (dealIndex === -1) return;
      const [deal] = sourceCol.splice(dealIndex, 1);

      const targetCol = next[targetStage];
      const adjustedIndex =
        targetStage === sourceStage && targetIndex > dealIndex ? targetIndex - 1 : targetIndex;
      targetCol.splice(
        Math.min(Math.max(adjustedIndex, 0), targetCol.length),
        0,
        deal,
      );

      const reindexed = reindexAll(next);

      // Optimistic update: totals reflect immediately.
      setColumns(reindexed);

      try {
        const updated = await api.deals.update(deal.id, {
          stage: targetStage,
          position: reindexed[targetStage].findIndex((d) => d.id === dealId) + 1,
          ...(nextProbability !== undefined
            ? { probability: clampProbability(nextProbability) }
            : {}),
        });
        // Replace the optimistically moved card with the server's version so
        // position/probability are exactly as stored.
        const final: Record<DealStage, Deal[]> = {} as Record<DealStage, Deal[]>;
        for (const stage of DEAL_STAGES) {
          final[stage] = reindexed[stage].map((d) =>
            d.id === updated.id ? { ...d, ...updated } : d,
          );
        }
        setColumns(final);
        toast.notify('success', `Moved ${deal.name} to ${stageLabel(targetStage)}.`);
      } catch (err) {
        // Revert optimistic update on error.
        setColumns(columns);
        toast.notify('error', `Could not move the deal: ${errorMessage(err)}`);
      }
    },
    [columns, reindexAll, reindexColumn, toast],
  );

  const handleDragStart = useCallback(
    (dealId: number, sourceStage: DealStage) => {
      setDragged({ dealId, sourceStage });
    },
    [],
  );

  const handleDragEnd = useCallback(() => {
    setDragged(null);
    setHoverTarget(null);
  }, []);

  const handleColumnDragOver = useCallback(
    (event: DragEvent, stage: DealStage) => {
      event.preventDefault();
      if (!dragged) return;
      setHover(stage, columns[stage].length);
    },
    [dragged, columns, setHover],
  );

  const finalizeDrop = useCallback(
    async (targetStage: DealStage) => {
      if (!dragged) return;
      const { dealId, sourceStage } = dragged;
      const targetCol = columns[targetStage];
      const hoverIndex =
        hoverTarget?.stage === targetStage ? hoverTarget.index : null;
      const targetIndex = hoverIndex == null ? targetCol.length : hoverIndex;

      let nextProbability: number | undefined;
      if (targetStage !== sourceStage) {
        const current = columns[sourceStage].find((d) => d.id === dealId);
        const previousProb = current ? current.probability : 0;
        const stageDefault = STAGE_DEFAULT_PROBABILITY[targetStage];
        const answer = window.prompt(
          `Moving from probability ${previousProb} to stage default ${stageDefault}.\nProbability of close for stage "${stageLabel(targetStage)}" (0-100):`,
          String(stageDefault),
        );
        if (answer === null) {
          return;
        }
        const parsed = Number(answer);
        if (!Number.isFinite(parsed) || parsed < CLAMP_MIN || parsed > CLAMP_MAX) {
          toast.notify('error', 'Probability must be a number between 0 and 100.');
          return;
        }
        nextProbability = Math.round(parsed);
      }

      await moveDeal(dealId, sourceStage, targetStage, targetIndex, nextProbability);
    },
    [dragged, columns, hoverTarget, moveDeal, toast],
  );

  const handleColumnDrop = useCallback(
    async (stage: DealStage) => {
      if (!dragged) return;
      await finalizeDrop(stage);
      setDragged(null);
      setHoverTarget(null);
    },
    [dragged, finalizeDrop],
  );

  const handleCardDragOver = useCallback(
    (stage: DealStage, index: number) => {
      if (!dragged) return;
      setHover(stage, index);
    },
    [dragged, setHover],
  );

  const handleCardDrop = useCallback(
    async (stage: DealStage, index: number) => {
      if (!dragged) return;
      setHover(stage, index);
      await finalizeDrop(stage);
      setDragged(null);
      setHoverTarget(null);
    },
    [dragged, finalizeDrop, setHover],
  );

  const handleNextStage = useCallback(
    async (deal: Deal) => {
      const currentIdx = DEAL_STAGES.indexOf(deal.stage);
      if (currentIdx === -1 || currentIdx >= DEAL_STAGES.length - 1) return;
      const targetStage = DEAL_STAGES[currentIdx + 1];
      const targetCol = columns[targetStage];
      const current = columns[deal.stage].find((d) => d.id === deal.id);
      const previousProb = current ? current.probability : 0;
      const stageDefault = STAGE_DEFAULT_PROBABILITY[targetStage];
      const answer = window.prompt(
        `Moving from probability ${previousProb} to stage default ${stageDefault}.\nProbability of close for stage "${stageLabel(targetStage)}" (0-100):`,
        String(stageDefault),
      );
      if (answer === null) return;
      const parsed = Number(answer);
      if (!Number.isFinite(parsed) || parsed < CLAMP_MIN || parsed > CLAMP_MAX) {
        toast.notify('error', 'Probability must be a number between 0 and 100.');
        return;
      }
      await moveDeal(deal.id, deal.stage, targetStage, targetCol.length, Math.round(parsed));
    },
    [columns, moveDeal, toast],
  );

  const handleAddDeal = useCallback((stage: DealStage) => {
    setAddingStage(stage);
    setAddFormOpen(true);
  }, []);

  const handleAddSaved = useCallback(
    async (saved: Deal) => {
      setAddFormOpen(false);
      // Insert the new deal at the end of its stage column.
      setColumns((current) => {
        const next = reindexAll({ ...current });
        next[saved.stage].push({ ...saved, position: next[saved.stage].length + 1 });
        return next;
      });
      toast.notify('success', `Added deal "${saved.name}".`);
      pipeline.reload();
    },
    [pipeline.reload, reindexAll],
  );

  if (pipeline.error) {
    return (
      <div className="page">
        <h1>Pipeline</h1>
        <p className="error">{pipeline.error}</p>
      </div>
    );
  }
  if (pipeline.loading || !pipeline.data) {
    return (
      <div className="page">
        <h1>Pipeline</h1>
        <p className="loading">Loading pipeline…</p>
      </div>
    );
  }

  return (
    <div className="page pipeline-page" aria-label="Pipeline board">
      <section className="pipeline-totals" aria-label="Board totals">
        <div className="total">
          <span className="total-label">Board total value</span>
          <span className="total-value" aria-label={`Board total value, ${formatCurrency(boardTotalValue)}`}>
            {formatCurrency(boardTotalValue)}
          </span>
        </div>
        <div className="total">
          <span className="total-label">Expected revenue</span>
          <span className="total-value" aria-label={`Expected revenue, ${formatCurrency(boardTotalExpected)}`}>
            {formatCurrency(boardTotalExpected)}
          </span>
        </div>
      </section>

      <div className="pipeline-board" role="grid" aria-label="Deal pipeline">
        {DEAL_STAGES.map((stage) => (
          <PipelineColumn
            key={stage}
            stage={stage}
            deals={columns[stage]}
            totalValue={columnTotals[stage].value}
            totalExpected={columnTotals[stage].expected}
            count={columnTotals[stage].count}
            dragged={dragged?.dealId ?? null}
            isDraggingOver={hoverTarget?.stage === stage}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onColumnDragOver={(event) => handleColumnDragOver(event, stage)}
            onColumnDrop={() => handleColumnDrop(stage)}
            onCardDragOver={handleCardDragOver}
            onCardDrop={handleCardDrop}
            onNextStage={handleNextStage}
            onAddDeal={() => handleAddDeal(stage)}
          />
        ))}
      </div>

      <DealForm
        open={addFormOpen}
        deal={null}
        organizations={organizations.data ?? []}
        contacts={[]}
        defaultStage={addingStage}
        defaultOrganizationId={organizations.data?.[0]?.id ?? null}
        onClose={() => {
          setAddFormOpen(false);
        }}
        onSaved={handleAddSaved}
      />
    </div>
  );
}
