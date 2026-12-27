// Timeline of activities for a contact or deal, newest first.
// Activities are editable and deletable; a checkbox marks follow-ups done.

import type { Activity } from '../types';
import { formatActivityAttribution } from '../lib/attribution';
import { activityTypeLabel } from '../lib/constants';
import { formatDateTime, formatDate } from '../lib/format';
import { Badge } from './Badge';

interface TimelineProps {
    activities: Activity[];
    onEdit: (activity: Activity) => void;
    onDelete: (activity: Activity) => void;
    onToggleDone: (activity: Activity) => void;
}

function typeTone(
    type: Activity['type'],
): 'sea' | 'marigold' | 'cerulean' | 'neutral' {
    switch (type) {
        case 'note':
            return 'marigold';
        case 'call':
            return 'sea';
        case 'email':
            return 'cerulean';
        default:
            return 'neutral';
    }
}

export function Timeline({
    activities,
    onEdit,
    onDelete,
    onToggleDone,
}: TimelineProps) {
    if (activities.length === 0) {
        return (
            <div className="empty-state">
                <p>Nothing logged yet.</p>
            </div>
        );
    }

    return (
        <ol className="timeline">
            {activities.map((activity) => (
                <li
                    key={activity.id}
                    className={
                        activity.done ? 'timeline-item done' : 'timeline-item'
                    }
                >
                    <div className="timeline-head">
                        <Badge tone={typeTone(activity.type)}>
                            {activityTypeLabel(activity.type)}
                        </Badge>
                        <span className="timeline-when">
                            {formatDateTime(activity.happened_at)}
                        </span>
                        <span className="timeline-actions">
                            <button
                                type="button"
                                className="link-button"
                                onClick={() => onEdit(activity)}
                            >
                                Edit
                            </button>
                            <button
                                type="button"
                                className="link-button danger"
                                onClick={() => onDelete(activity)}
                            >
                                Delete
                            </button>
                        </span>
                    </div>
                    <p className="timeline-description">
                        {activity.description}
                    </p>
                    <div className="timeline-meta">
                        <label className="done-toggle">
                            <input
                                type="checkbox"
                                checked={activity.done}
                                onChange={() => onToggleDone(activity)}
                                aria-label={
                                    activity.done
                                        ? `Mark “${activity.description}” not done`
                                        : `Mark “${activity.description}” done`
                                }
                            />
                            Done
                        </label>
                        {activity.follow_up_date !== null && (
                            <span className="follow-up">
                                Follow-up: {formatDate(activity.follow_up_date)}
                            </span>
                        )}
                        {(() => {
                            const attribution =
                                formatActivityAttribution(activity);
                            return attribution ? (
                                <span className="timeline-attribution">
                                    {attribution}
                                </span>
                            ) : null;
                        })()}
                    </div>
                </li>
            ))}
        </ol>
    );
}
