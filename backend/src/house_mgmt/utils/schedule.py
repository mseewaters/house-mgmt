"""
When recurring tasks are due and how long they stay on the screen
All dates are in the kitchen's timezone. Stored timestamps are UTC.
"""
import re
from calendar import monthrange
from datetime import date, datetime, timedelta
from typing import Optional

import pytz

KITCHEN_TZ = pytz.timezone('America/New_York')

# Days an unfinished task stays after its due date, when none is set.
# Daily tasks always expire the same day, so a missed pill never sits beside today's.
DEFAULT_KEEP_DAYS = {'Weekly': 3, 'Monthly': 7, 'Every': 7}
MAX_KEEP_DAYS = 28  # the hourly status job looks back 30 days

WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']


def resolve_keep_days(frequency: str, keep_days: Optional[int]) -> Optional[int]:
    """Days an unfinished task stays on the screen after its due date. None means until it is done."""
    if frequency == 'Once':
        return None
    if frequency == 'Daily':
        return 0
    return DEFAULT_KEEP_DAYS.get(frequency, 0) if keep_days is None else int(keep_days)


def latest_due_date(
    frequency: str,
    due: str,
    on: date,
    every: Optional[int] = None,
    unit: Optional[str] = None,
    start: Optional[date] = None
) -> Optional[date]:
    """
    The most recent due date on or before `on`, or None if the schedule is not valid.
    'Every' counts from `start`, which must not be after `on`.
    """
    if frequency == 'Daily':
        return on
    if frequency == 'Weekly' and due.lower() in WEEKDAYS:
        return on - timedelta(days=(on.weekday() - WEEKDAYS.index(due.lower())) % 7)
    if frequency == 'Monthly':
        # Admin saves '1st' or '15th'
        match = re.fullmatch(r'(\d{1,2})(st|nd|rd|th)?', due.strip().lower())
        day = int(match.group(1)) if match else 0
        if 1 <= day <= 31:
            this_month = _day_in_month(on.year, on.month, day)
            return this_month if this_month <= on else _day_in_month(on.year, on.month - 1, day)
    if frequency == 'Every' and every and start:
        if unit in ('day', 'week'):
            step = every * (7 if unit == 'week' else 1)
            return on - timedelta(days=(on - start).days % step)
        if unit == 'month':
            months = (on.year - start.year) * 12 + on.month - start.month
            months -= months % every
            latest = _day_in_month(start.year, start.month + months, start.day)
            return latest if latest <= on else _day_in_month(start.year, start.month + months - every, start.day)
    return None


def _day_in_month(year: int, month: int, day: int) -> date:
    """
    That day of the month, or the month's last day if it is shorter.
    `month` may run past either end of the year: 0 is last December, 13 is next January.
    """
    year, month = year + (month - 1) // 12, (month - 1) % 12 + 1
    return date(year, month, min(day, monthrange(year, month)[1]))


def kitchen_today() -> date:
    return datetime.now(KITCHEN_TZ).date()


def kitchen_midnight(day: date) -> datetime:
    """The start of `day` in the kitchen"""
    return KITCHEN_TZ.localize(datetime(day.year, day.month, day.day))
