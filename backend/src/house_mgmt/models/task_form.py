"""
The Add task form: one task for one or more people, or for House
Following Best-practices.md: All inputs validated with Pydantic models
"""
from datetime import date
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from models.recurring_task import HOUSE, RecurringTaskCreate
from utils.schedule import MAX_KEEP_DAYS, WEEKDAYS, kitchen_today


class Repeat(BaseModel):
    unit: Literal["once", "day", "week", "month"]
    every: int = Field(0, ge=0, le=52, description="Units between due dates. Not used for once")
    
    @model_validator(mode='after')
    def check_every(self):
        if self.unit != 'once' and self.every < 1:
            raise ValueError("every must be at least 1")
        return self


class TaskForm(BaseModel):
    title: str
    assignees: List[str] = Field(..., min_length=1, max_length=20, description="Family member UUIDs, or just house")
    period: Literal["anytime", "morning", "afternoon", "evening"] = "anytime"
    repeat: Repeat
    start_date: Optional[date] = Field(None, description="First due date. Repeating tasks start today if not set")
    keep_days: Optional[int] = Field(None, ge=0, le=MAX_KEEP_DAYS)
    category: Literal["Medication", "Feeding", "Health", "Hygiene", "Cleaning", "Other"] = "Other"
    
    @field_validator('title')
    @classmethod
    def validate_title(cls, v):
        return RecurringTaskCreate.validate_task_name(v)
    
    @field_validator('assignees')
    @classmethod
    def validate_assignees(cls, v):
        unique = list(dict.fromkeys(v))
        if HOUSE in unique and len(unique) > 1:
            raise ValueError("House cannot be combined with people")
        return unique
    
    def to_recurring_tasks(self) -> List[RecurringTaskCreate]:
        """A separate task for each person, so finishing one leaves the others"""
        time_of_day = self.period.capitalize()
        schedule = {'start_date': self.start_date, 'time_of_day': time_of_day}
        start = self.start_date or kitchen_today()
        if self.repeat.unit == 'once':
            schedule['frequency'] = 'Once'
        elif self.repeat.every > 1:
            schedule.update(frequency='Every', every=self.repeat.every, unit=self.repeat.unit)
        elif self.repeat.unit == 'day':
            schedule.update(frequency='Daily', due=time_of_day)
        elif self.repeat.unit == 'week':
            schedule.update(frequency='Weekly', due=WEEKDAYS[start.weekday()].capitalize())
        else:
            schedule.update(frequency='Monthly', due=_ordinal(start.day))
        
        return [
            RecurringTaskCreate(
                task_name=self.title,
                assigned_to=assignee,
                keep_days=self.keep_days,
                category=self.category,
                status='Active',
                **schedule
            )
            for assignee in self.assignees
        ]


class TaskEdit(TaskForm):
    """The same form for a saved task, which belongs to one person or House"""
    assignees: List[str] = Field(..., min_length=1, max_length=1)
    status: Literal["Active", "Inactive"]

    def to_recurring_task(self) -> RecurringTaskCreate:
        return self.to_recurring_tasks()[0].model_copy(update={'status': self.status})


def _ordinal(day: int) -> str:
    """1 -> '1st', the way Admin saves days of the month"""
    suffix = 'th' if 11 <= day <= 13 else {1: 'st', 2: 'nd', 3: 'rd'}.get(day % 10, 'th')
    return f'{day}{suffix}'
