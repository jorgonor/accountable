// Activity attribution wording (docs/specs/auth.md): an activity shows its
// creator email, plus the updater email only when a different person last
// changed it. Same person collapses to "Created by …" alone. This collapse
// applies only to activities; entity details always show both people.
// Legacy rows may have null attribution: the missing segment is omitted.

import type { Activity } from '../types';

type AttributedActivity = Pick<
    Activity,
    'created_by_id' | 'updated_by_id' | 'created_by_email' | 'updated_by_email'
>;

function samePerson(activity: AttributedActivity): boolean {
    // Compare identity by id when both are present, not just email strings.
    if (activity.created_by_id !== null && activity.updated_by_id !== null) {
        return activity.created_by_id === activity.updated_by_id;
    }
    if (
        activity.created_by_email !== null &&
        activity.updated_by_email !== null
    ) {
        return (
            activity.created_by_email.toLowerCase() ===
            activity.updated_by_email.toLowerCase()
        );
    }
    return false;
}

export function formatActivityAttribution(
    activity: AttributedActivity,
): string {
    const creator = activity.created_by_email;
    const updater = activity.updated_by_email;
    if (creator && updater && !samePerson(activity)) {
        return `Created by ${creator} and updated by ${updater}`;
    }
    if (creator) {
        return `Created by ${creator}`;
    }
    if (updater) {
        return `Updated by ${updater}`;
    }
    return '';
}
