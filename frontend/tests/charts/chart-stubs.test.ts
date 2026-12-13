// Chart test stubs (Phase 8 placeholder).
//
// The dashboard charts — line chart (deals won and revenue won by month),
// bar chart (funnel value by stage) and the pipeline visual — are built in
// T5 (docs/tickets/t5-dashboard-recycle-bin.md). These stubs mark the
// coverage that must replace them; do not delete without real tests.

import { describe, it } from 'vitest';

describe('dashboard charts (T5)', () => {
  it.todo('line chart renders deals won and revenue won month by month');
  it.todo('bar chart renders funnel value by stage');
  it.todo('pipeline visual renders the board summary');
  it.todo('figures recompute when the underlying data changes');
});