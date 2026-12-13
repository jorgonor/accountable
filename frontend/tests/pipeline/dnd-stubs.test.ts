// Pipeline drag-and-drop test stubs (Phase 8 placeholder).
//
// The pipeline board itself is T4 (docs/tickets/t4-pipeline-board.md).
// These stubs mark the coverage that must replace them; do not delete
// without real tests.

import { describe, it } from 'vitest';

describe('pipeline DnD (T4)', () => {
  it.todo('dragging between columns changes the deal stage and prompts for probability');
  it.todo('dragging within a column changes position; the card stays after a refresh');
  it.todo('board and column totals update immediately on move');
  it.todo('add-deal-in-column starts at that stage');
  it.todo('the “next stage” right-arrow button works as a fallback to drag-and-drop');
  it.todo('late deals stand out on cards');
});