// Dashboard landing page (/): headline metrics, won-revenue line chart,
// funnel bar chart, pipeline visual, recent activity and upcoming/overdue
// follow-ups. All figures recompute when the data changes (refetch on focus
// so a deal marked won/lost or a follow-up added/done is reflected).

import { useCallback, useEffect, useMemo } from 'react';
import { api, errorMessage } from '../lib/api';
import { useResource } from '../lib/hooks';
import { isOpenStage } from '../lib/constants';
import { isDealLate } from '../lib/deals';
import { formatCurrency, formatDate, formatDateTime, formatNumber, todayString } from '../lib/format';
import type { Activity, Deal, DealStage } from '../types';
import { BarChart } from '../components/charts/BarChart';
import { LineChart } from '../components/charts/LineChart';
import { PipelineVisual } from '../components/charts/PipelineVisual';
import { EmptyState } from '../components/EmptyState';
import { ErrorNotice } from '../components/ErrorNotice';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../components/Toast';

const METRIC_COLORS: Record<string, string> = {
  'open-pipeline': 'sea',
  'expected-revenue': 'marigold',
  'won-this-month': 'coral',
  'follow-ups-due': 'cerulean',
  'late-deals': 'raspberry',
};

function activityMeta(activity: Activity, dealById: Map<number, Deal>, contactNameById: Map<number, string>, orgNameById: Map<number, string>): string {
  if (activity.deal_id !== null && activity.deal_id !== undefined) {
    const deal = dealById.get(activity.deal_id);
    const org = deal ? orgNameById.get(deal.organization_id) ?? null : null;
    const dealName = deal ? deal.name : 'a deal';
    return org ? `${org} · ${dealName}` : dealName;
  }
  if (activity.contact_id !== null && activity.contact_id !== undefined) {
    const contactName = contactNameById.get(activity.contact_id) ?? 'a contact';
    return contactName;
  }
  return '';
}

function isStageChange(activity: Activity): boolean {
  return /^Moved from /.test(activity.description ?? '');
}

function relativeFollowUpLabel(followUpDate: string | null, today: string): string {
  if (followUpDate === null) return today;
  if (followUpDate === today) return 'Due today';
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowString = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  if (followUpDate === tomorrowString) return 'Due tomorrow';
  return formatDate(followUpDate);
}

export function DashboardPage() {
  const dashboard = useResource(() => api.dashboard.list(), []);
  const deals = useResource(() => api.deals.list(), []);
  const pipeline = useResource(() => api.pipeline.list(), []);
  const organizations = useResource(() => api.organizations.list(), []);
  const contacts = useResource(() => api.contacts.list(), []);
  const toast = useToast();

  // Recompute all figures when the window regains focus, so a deal marked
  // won/lost or a follow-up added/done elsewhere is reflected without a
  // manual refresh.
  const refetchAll = useCallback(() => {
    dashboard.reload();
    deals.reload();
    pipeline.reload();
    organizations.reload();
    contacts.reload();
  }, [dashboard.reload, deals.reload, pipeline.reload, organizations.reload, contacts.reload]);

  useEffect(() => {
    window.addEventListener('focus', refetchAll);
    return () => window.removeEventListener('focus', refetchAll);
  }, [refetchAll]);

  const wonByMonth = dashboard.data?.won_revenue_by_month ?? [];
  const openPipelineExpected = dashboard.data?.open_pipeline_expected_value_cents ?? 0;
  const funnel: Record<DealStage, number> =
    (dashboard.data?.funnel_by_stage ?? {}) as Record<DealStage, number>;
  const recent = dashboard.data?.recent_activities ?? [];
  const upcoming = dashboard.data?.upcoming_follow_ups ?? [];
  const overdue = dashboard.data?.overdue_follow_ups ?? [];

  const allDeals = deals.data ?? [];
  const openDeals = allDeals.filter((deal) => isOpenStage(deal.stage));
  const openPipelineValue = openDeals.reduce((sum, deal) => sum + deal.value_cents, 0);
  const lateDeals = allDeals.filter((deal) => isDealLate(deal));

  const today = todayString();
  const currentMonth = today.slice(0, 7); // "YYYY-MM"
  const wonThisMonthCents = wonByMonth.find((row) => row.month === currentMonth)?.won_value_cents ?? 0;
  const wonThisMonthCount = allDeals.filter(
    (deal) =>
      deal.stage === 'won' &&
      deal.actual_close_date !== null &&
      deal.actual_close_date.slice(0, 7) === currentMonth,
  ).length;

  const orgNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const org of organizations.data ?? []) map.set(org.id, org.name);
    return map;
  }, [organizations.data]);
  const contactNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const contact of contacts.data ?? []) map.set(contact.id, contact.name);
    return map;
  }, [contacts.data]);
  const dealById = useMemo(() => {
    const map = new Map<number, Deal>();
    for (const deal of allDeals) map.set(deal.id, deal);
    return map;
  }, [allDeals]);

  const followUpsDue = upcoming.length + overdue.length;

  // Error/loading states are checked after all hooks so hook order stays
  // identical on every render (React rules of hooks).
  if (dashboard.error) return <ErrorNotice message={dashboard.error} />;
  if (dashboard.loading || !dashboard.data) {
    return (
      <div className="page">
        <PageHeader title="Dashboard" subtitle="How sales are going at a glance." />
        <p className="loading">Loading dashboard…</p>
      </div>
    );
  }

  async function markDone(activity: Activity) {
    try {
      await api.activities.update(activity.id, { done: true });
      toast.notify('success', `Marked “${activity.description}” done.`);
      refetchAll();
    } catch (err) {
      toast.notify('error', `Could not mark the follow-up done: ${errorMessage(err)}`);
    }
  }

  return (
    <div className="page dashboard-page">
      <PageHeader title="Dashboard" subtitle="How sales are going at a glance." />

      {deals.error && <ErrorNotice message={deals.error} />}
      {pipeline.error && <ErrorNotice message={pipeline.error} />}
      {organizations.error && <ErrorNotice message={organizations.error} />}
      {contacts.error && <ErrorNotice message={contacts.error} />}

      {/* Headline metrics — one brand colour per key figure. */}
      <div className="metrics">
        <div className={`metric metric-open-pipeline ${METRIC_COLORS['open-pipeline']}`}>
          <div className="label">Open pipeline</div>
          <div className="value">{formatCurrency(openPipelineValue)}</div>
          <div className="delta">{formatNumber(openDeals.length)} open deal{openDeals.length === 1 ? '' : 's'}</div>
        </div>
        <div className={`metric metric-expected-revenue ${METRIC_COLORS['expected-revenue']}`}>
          <div className="label">Expected revenue</div>
          <div className="value">{formatCurrency(openPipelineExpected)}</div>
          <div className="delta">value × probability</div>
        </div>
        <div className={`metric metric-won-this-month ${METRIC_COLORS['won-this-month']}`}>
          <div className="label">Won this month</div>
          <div className="value">{formatCurrency(wonThisMonthCents)}</div>
          <div className="delta">{formatNumber(wonThisMonthCount)} deal won this month{wonThisMonthCount === 1 ? '' : 's'}</div>
        </div>
        <div className={`metric metric-follow-ups-due ${METRIC_COLORS['follow-ups-due']}`}>
          <div className="label">Follow-ups due</div>
          <div className="value">{formatNumber(followUpsDue)}</div>
          <div className="delta">{formatNumber(overdue.length)} overdue, {formatNumber(upcoming.length)} upcoming</div>
        </div>
        <div className={`metric metric-late-deals ${METRIC_COLORS['late-deals']}`}>
          <div className="label">Deals running late</div>
          <div className="value">{formatNumber(lateDeals.length)}</div>
          <div className="delta">open past expected close</div>
        </div>
      </div>

      {/* Charts side by side. */}
      <div className="charts">
        <section className="chart-panel">
          {wonByMonth.length === 0 ? (
            <EmptyState message="No won revenue yet." />
          ) : (
            <LineChart data={wonByMonth} />
          )}
        </section>
        <section className="chart-panel">
          <BarChart funnel={funnel} />
        </section>
      </div>

      {/* Pipeline at a glance. */}
      <section className="pipeline-section">
        <div className="section-head">
          <h2>Pipeline at a glance</h2>
          <p className="subtitle">Snapshot of open deals by stage, with per-column value and expected revenue.</p>
        </div>
        <PipelineVisual columns={pipeline.data?.columns ?? []} />
      </section>

      {/* Recent activity and follow-ups side by side. */}
      <div className="two-col">
        <section className="list-card">
          <div className="section-head">
            <h2>Recent activity</h2>
          </div>
          {recent.length === 0 ? (
            <EmptyState message="No recent activity." />
          ) : (
            <ul className="activity-list">
              {recent.map((activity) => {
                const meta = activityMeta(activity, dealById, contactNameById, orgNameById);
                const tone = isStageChange(activity) ? 'sea' : activity.type === 'note' ? 'marigold' : activity.type === 'call' ? 'sea' : 'cerulean';
                return (
                  <li key={activity.id} className="activity-item">
                    <div className="activity-body">
                      <div className="activity-who">{activity.description}</div>
                      {meta && <div className="activity-meta">{meta}</div>}
                    </div>
                    <div className="activity-when">{formatDateTime(activity.happened_at)}</div>
                    <span className={`activity-tag ${tone}`}>{isStageChange(activity) ? 'Stage change' : activityTypeLabel(activity.type)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="list-card follow-ups-card">
          <div className="section-head">
            <h2>Follow-ups — tasks until done</h2>
          </div>
          {followUpsDue === 0 ? (
            <EmptyState message="No follow-ups due." />
          ) : (
            <>
              {upcoming.length > 0 && (
                <>
                  <h3 style={{ fontSize: '12px', margin: '0 0 8px', color: '#5C7078', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Upcoming</h3>
                  <ul className="followup-list">
                    {upcoming.map((activity) => {
                      const meta = activityMeta(activity, dealById, contactNameById, orgNameById);
                      return (
                        <li key={activity.id} className="followup-item">
                          <div className="followup-body">
                            <div className="followup-who">{activity.description}</div>
                            {meta && <div className="followup-meta">{meta}</div>}
                          </div>
                          <div className="followup-actions">
                            <span className="followup-when">{relativeFollowUpLabel(activity.follow_up_date, today)}</span>
                            <button
                              type="button"
                              className="link-button"
                              aria-label={`Mark “${activity.description}” done`}
                              onClick={() => markDone(activity)}
                            >
                              Done
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
              {overdue.length > 0 && (
                <>
                  <h3 style={{ fontSize: '12px', margin: '16px 0 8px', color: '#C92B51', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Overdue</h3>
                  <ul className="followup-list">
                    {overdue.map((activity) => {
                      const meta = activityMeta(activity, dealById, contactNameById, orgNameById);
                      return (
                        <li key={activity.id} className="followup-item followup-item-overdue">
                          <div className="followup-body">
                            <div className="followup-who">{activity.description}</div>
                            {meta && <div className="followup-meta">{meta}</div>}
                          </div>
                          <div className="followup-actions">
                            <span className="followup-when followup-when-overdue">Overdue</span>
                            <button
                              type="button"
                              className="link-button"
                              aria-label={`Mark “${activity.description}” done`}
                              onClick={() => markDone(activity)}
                            >
                              Done
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function activityTypeLabel(type: Activity['type']): string {
  return type.charAt(0).toUpperCase() + type.slice(1);
}
