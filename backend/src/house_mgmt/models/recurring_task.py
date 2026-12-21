"""
Recurring Task Pydantic models with enhanced security validation
Following Best-practices.md: All inputs validated with Pydantic models
"""
from pydantic import BaseModel, Field, field_validator, model_validator
from typing import Literal, Optional
from datetime import date, datetime
import re
from utils.schedule import KITCHEN_TZ, MAX_KEEP_DAYS, kitchen_today, resolve_keep_days

HOUSE = 'house'  # assigned_to for tasks that belong to no one person

class RecurringTaskCreate(BaseModel):
    """Model for creating recurring task with enhanced security validation"""
    task_name: str = Field(..., description="Recurring task name")
    assigned_to: str = Field(..., description="Family member UUID, or house")
    frequency: Literal["Once", "Daily", "Weekly", "Monthly", "Every"] = Field(..., description="Task frequency. Every also needs every and unit")
    due: Optional[str] = Field(None, description="Daily: time of day. Weekly: weekday. Monthly: day of the month. Filled in for Once and Every")
    every: Optional[int] = Field(None, description="For Every: how many units between due dates")
    unit: Optional[Literal["day", "week", "month"]] = Field(None, description="For Every")
    start_date: Optional[date] = Field(None, description="First date it can be due. Every counts from here. Once without a date is never late")
    time_of_day: Optional[Literal["Anytime", "Morning", "Afternoon", "Evening"]] = Field(None, description="Daily tasks use due instead")
    overdue_when: Literal["Immediate", "1 hour", "6 hours", "1 day", "3 days", "7 days"] = Field("Immediate", description="No longer used. Replaced by keep_days")
    keep_days: Optional[int] = Field(None, ge=0, le=MAX_KEEP_DAYS, description="Days to keep an unfinished task after its due date. Daily tasks always use 0")
    category: Literal["Medication", "Feeding", "Health", "Hygiene", "Cleaning", "Other"] = Field(..., description="Task category")
    status: Literal["Active", "Inactive"] = Field(..., description="Task status")
    
    @field_validator('task_name')
    @classmethod
    def validate_task_name(cls, v):
        """Validate task name with security considerations"""
        if not v or not v.strip():
            raise ValueError("Task name cannot be empty")
        
        # Security: Remove control characters and excessive whitespace
        sanitized = re.sub(r'\s+', ' ', v.strip())
        sanitized = ''.join(char for char in sanitized if ord(char) >= 32)
        
        if len(sanitized) > 60:
            raise ValueError("Task name must be 60 characters or less")
        if len(sanitized) == 0:
            raise ValueError("Task name cannot be empty after sanitization")
            
        # Security: Basic injection prevention
        suspicious_patterns = ['<script', 'javascript:', 'data:', 'vbscript:']
        if any(pattern in sanitized.lower() for pattern in suspicious_patterns):
            raise ValueError("Task name contains invalid content")
            
        return sanitized
    
    @field_validator('assigned_to')
    @classmethod
    def validate_assigned_to(cls, v):
        """Validate assigned_to with basic format check"""
        if not v or not v.strip():
            raise ValueError("assigned_to cannot be empty")
        
        # Security: Basic format validation (UUID-like or test format)
        sanitized = v.strip()
        if len(sanitized) < 5 or len(sanitized) > 50:
            raise ValueError("assigned_to has invalid length")
            
        # Allow UUID format or test format like "member-uuid-123"
        if not re.match(r'^[a-zA-Z0-9\-]+$', sanitized):
            raise ValueError("assigned_to contains invalid characters")
            
        return sanitized
    
    @field_validator('due')
    @classmethod
    def validate_due(cls, v):
        """Validate due field content"""
        if v is None:
            return v
        if not v or not v.strip():
            raise ValueError("due cannot be empty")
            
        # Security: Limit due field content and sanitize
        sanitized = v.strip()[:20]  # Limit length
        sanitized = ''.join(char for char in sanitized if ord(char) >= 32)
        
        return sanitized
    
    @model_validator(mode='after')
    def complete_schedule(self):
        """Check that the schedule is complete, and drop settings its frequency does not use"""
        if self.frequency == 'Every':
            # Every 1 is Daily, Weekly or Monthly
            if not self.unit or not self.every or not 2 <= self.every <= 52:
                raise ValueError("Every needs a unit and a number from 2 to 52")
            self.start_date = self.start_date or kitchen_today()
        else:
            self.every = self.unit = None
        
        if self.frequency == 'Daily':
            self.time_of_day = None
        else:
            self.time_of_day = self.time_of_day or 'Anytime'
        
        if self.frequency == 'Once' and self.time_of_day != 'Anytime':
            # Choosing a time of day means today
            self.start_date = self.start_date or kitchen_today()
        if self.frequency in ('Once', 'Every'):
            self.due = self.start_date.isoformat() if self.start_date else 'No date'
        elif not self.due:
            raise ValueError("due is required")
        return self

class RecurringTaskModel(BaseModel):
    """Complete recurring task model with timestamps"""
    task_id: str
    task_name: str
    assigned_to: str
    frequency: str
    due: str
    overdue_when: str
    every: Optional[int] = None
    unit: Optional[str] = None
    start_date: Optional[date] = None
    time_of_day: Optional[str] = None
    keep_days: Optional[int] = None  # None: until it is done
    category: str
    status: str
    created_at: datetime
    updated_at: datetime
    
    @model_validator(mode='after')
    def fill_keep_days(self):
        """Tasks saved before this setting existed get the default for their frequency"""
        self.keep_days = resolve_keep_days(self.frequency, self.keep_days)
        if self.frequency != 'Daily':
            self.time_of_day = self.time_of_day or 'Anytime'
        return self
    
    @property
    def first_date(self) -> Optional[date]:
        """The first date this can be due, if there is one"""
        if self.frequency == 'Once' and not self.start_date:
            return self.created_at.astimezone(KITCHEN_TZ).date()
        return self.start_date
