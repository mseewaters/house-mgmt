"""
When recurring tasks are due and how long they stay on the screen
All dates are in the kitchen's timezone. Stored timestamps are UTC.
"""
import re
from datetime import date, datetime, timedelta
from typing import Optional

import pytz

KITCHEN_TZ = pytz.timezone('America/New_York')

# Days an unfinished task stays after its due date, when none is set.
# Daily tasks always expire the same day, so a missed pill never sits beside today's.
DEFAULT_KEEP_DAYS = {'Weekly': 3, 'Monthly': 7}
MAX_KEEP_DAYS = 28  # the hourly status job looks back 30 days

WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']


def resolve_keep_days(frequency: str, keep_days: Optional[int]) -> int:
    """Days an unfinished task stays on the screen after its due date"""
    if frequency == 'Daily':
        return 0
    return DEFAULT_KEEP_DAYS.get(frequency, 0) if keep_days is None else int(keep_days)


def latest_due_date(frequency: str, due: str, on: date) -> Optional[date]:
    """The most recent due date on or before `on`, or None if the schedule is not valid"""
    if frequency == 'Daily':
        return on
    if frequency == 'Weekly' and due.lower() in WEEKDAYS:
        return on - timedelta(days=(on.weekday() - WEEKDAYS.index(due.lower())) % 7)
    if frequency == 'Monthly':
        # Admin saves '1st' or '15th'. Days 1-28 exist in every month.
        match = re.fullmatch(r'(\d{1,2})(st|nd|rd|th)?', due.strip().lower())
        day = int(match.group(1)) if match else 0
        if 1 <= day <= 28:
            month = on if on.day >= day else on.replace(day=1) - timedelta(days=1)
            return month.replace(day=day)
    return None


def kitchen_midnight(day: date) -> datetime:
    """The start of `day` in the kitchen"""
    return KITCHEN_TZ.localize(datetime(day.year, day.month, day.day))
