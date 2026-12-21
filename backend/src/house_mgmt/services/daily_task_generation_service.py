"""
Daily Task Generation Service - Generate daily tasks from recurring task templates
Following Best-practices.md: Service layer business logic, UTC timestamps, structured logging
Following technical design: Daily task generation process
"""
from typing import List, Optional
from datetime import datetime, date, timedelta
import re
from models.daily_task import DailyTaskCreate, DailyTaskModel
from models.recurring_task import RecurringTaskModel
from dal.daily_task_dal import DailyTaskDAL
from dal.recurring_task_dal import RecurringTaskDAL
from utils.logging import log_info, log_error
from utils.schedule import KITCHEN_TZ, latest_due_date


class DailyTaskGenerationService:
    """
    Service for generating daily task instances from recurring task templates
    
    Responsibilities:
    - Query active recurring tasks
    - Apply frequency logic (once, daily, weekly, monthly, or every N days, weeks or months)
    - Generate daily task instances for specific dates
    - Prevent duplicate generation
    - Handle business validation
    """
    
    def __init__(self, table_name: str = None) -> None:
        """
        Initialize service with DAL dependencies
        
        Args:
            table_name: DynamoDB table name (optional, for testing)
        """
        self._daily_task_dal = DailyTaskDAL(table_name=table_name)
        self._recurring_task_dal = RecurringTaskDAL(table_name=table_name)
    
    def generate_daily_tasks_for_date(self, target_date: str) -> List[DailyTaskModel]:
        """
        Generate daily tasks for a specific date from active recurring tasks
        
        Args:
            target_date: Date in YYYY-MM-DD format
            
        Returns:
            List of generated daily task instances
            
        Raises:
            ValueError: If date format is invalid or empty
            RuntimeError: If unexpected error occurs
        """
        try:
            # Validation (Best-practices.md: All inputs validated)
            if not target_date or not target_date.strip():
                raise ValueError("Date cannot be empty")
            
            # Validate date format
            target_date = target_date.strip()
            if not re.match(r'^\d{4}-\d{2}-\d{2}$', target_date):
                raise ValueError("Invalid date format. Expected YYYY-MM-DD")
            
            try:
                parsed_date = datetime.strptime(target_date, '%Y-%m-%d').date()
            except ValueError:
                raise ValueError("Invalid date format. Expected YYYY-MM-DD")
            
            due_tasks = [
                task for task in self._active_recurring_tasks()
                if self._due_on_or_before(task, parsed_date) == parsed_date
            ]
            existing_tasks = self._daily_task_dal.get_daily_tasks_by_date(target_date)
            created_tasks = self._create_missing(due_tasks, parsed_date, existing_tasks)
            generated_tasks = existing_tasks + created_tasks
            
            log_info(
                "Daily task generation completed",
                target_date=target_date,
                existing_count=len(existing_tasks),
                created_count=len(created_tasks)
            )
            
            return generated_tasks
            
        except ValueError:
            # Re-raise validation errors (safe to return details)
            raise
        except Exception as e:
            # Log full details, return generic message (Best-practices.md requirement)
            log_error(
                "Failed to generate daily tasks",
                error=str(e),
                target_date=target_date if 'target_date' in locals() else None
            )
            raise RuntimeError("An error occurred while generating daily tasks")
    
    def create_missing_tasks(self, now: datetime, only: Optional[RecurringTaskModel] = None) -> List[DailyTaskModel]:
        """
        Create any task that should be on the screen now but does not exist, for example
        because the nightly job failed or the recurring task was just added
        
        Args:
            now: Current time, timezone-aware
            only: Limit this to one recurring task
        """
        today = now.astimezone(KITCHEN_TZ).date()
        tasks_by_due_date = {}
        for task in [only] if only else self._active_recurring_tasks():
            due_date = self._due_on_or_before(task, today)
            if due_date is None or self._expired(task, due_date, today):
                continue
            # A schedule added or changed after its last due date does not start out late
            if task.frequency != "Once" and due_date < today and due_date < task.updated_at.astimezone(KITCHEN_TZ).date():
                continue
            tasks_by_due_date.setdefault(due_date, []).append(task)
        
        created = []
        for due_date, tasks in tasks_by_due_date.items():
            existing = self._daily_task_dal.get_daily_tasks_by_date(due_date.isoformat())
            created += self._create_missing(tasks, due_date, existing)
        return created
    
    def get_tasks_for_screen(self, now: datetime) -> List[DailyTaskModel]:
        """
        Today's tasks, plus unfinished chores from earlier days that have not expired.
        A late chore finished today is included too, so it shows as done.
        """
        today = now.astimezone(KITCHEN_TZ).date()
        earlier = {}
        for task in self._active_recurring_tasks():
            # Only the latest due date counts, so the next one replaces an unfinished one
            due_date = self._due_on_or_before(task, today)
            if due_date and due_date < today and not self._expired(task, due_date, today):
                earlier.setdefault(due_date, set()).add(task.task_id)
        
        tasks = self._daily_task_dal.get_daily_tasks_by_date(today.isoformat())
        for due_date, recurring_ids in earlier.items():
            for task in self._daily_task_dal.get_daily_tasks_by_date(due_date.isoformat()):
                if task.recurring_task_id not in recurring_ids:
                    continue
                if self._is_open(task, now):
                    if task.overdue_at <= now:
                        task.days_late = (today - due_date).days
                    tasks.append(task)
                elif task.completed_at and task.completed_at.astimezone(KITCHEN_TZ).date() == today:
                    tasks.append(task)
        return tasks
    
    def apply_definition_change(
        self,
        before: RecurringTaskModel,
        after: Optional[RecurringTaskModel],
        now: datetime
    ) -> None:
        """
        Bring the open task in line after a recurring task is edited, or deleted (after=None).
        Finished tasks are history and never change.
        """
        today = now.astimezone(KITCHEN_TZ).date()
        active = after if after and after.status == "Active" else None
        due_before = self._due_on_or_before(before, today)
        due_after = self._due_on_or_before(active, today) if active else None
        
        if due_before:
            for task in self._daily_task_dal.get_daily_tasks_by_date(due_before.isoformat()):
                if task.recurring_task_id != before.task_id or not self._is_open(task, now):
                    continue
                if due_after == due_before:
                    self._daily_task_dal.replace_open_task(
                        task, self._create_daily_task_from_recurring(active, task.date))
                else:
                    self._daily_task_dal.delete_open_task(task)
        
        if active:
            self.create_missing_tasks(now, only=active)
    
    def remove_finished_one_time_tasks(self, now: datetime) -> int:
        """
        Take one-time tasks off the task list once they are done. This waits until the next
        day, so they can still be undone. The completed daily task stays as history.
        """
        today = now.astimezone(KITCHEN_TZ).date()
        removed = 0
        for recurring_task in self._recurring_task_dal.get_all_recurring_tasks():
            if recurring_task.frequency != "Once" or recurring_task.first_date > today:
                continue
            for task in self._daily_task_dal.get_daily_tasks_by_date(recurring_task.first_date.isoformat()):
                if (task.recurring_task_id == recurring_task.task_id and task.status == "Completed"
                        and task.completed_at.astimezone(KITCHEN_TZ).date() < today):
                    self._recurring_task_dal.delete_recurring_task(recurring_task.task_id)
                    removed += 1
        return removed
    
    def _active_recurring_tasks(self) -> List[RecurringTaskModel]:
        return [task for task in self._recurring_task_dal.get_all_recurring_tasks() if task.status == "Active"]
    
    def _due_on_or_before(self, task: RecurringTaskModel, day: date) -> Optional[date]:
        """The task's latest due date, or None if it has not started or its schedule is not valid (logged)"""
        if task.first_date and task.first_date > day:
            return None
        if task.frequency == "Once":
            return task.first_date
        due_date = latest_due_date(task.frequency, task.due, day, every=task.every, unit=task.unit, start=task.start_date)
        if due_date and task.first_date and due_date < task.first_date:
            return None
        if due_date is None:
            log_error(
                "Recurring task has an invalid schedule",
                recurring_task_id=task.task_id,
                frequency=task.frequency,
                due=task.due
            )
        return due_date
    
    @staticmethod
    def _expired(task: RecurringTaskModel, due_date: date, today: date) -> bool:
        return task.keep_days is not None and today > due_date + timedelta(days=task.keep_days)
    
    @staticmethod
    def _is_open(task: DailyTaskModel, now: datetime) -> bool:
        return task.status in ("Pending", "Overdue") and now < task.clear_at
    
    def _create_missing(self, recurring_tasks, due_date: date, existing: List[DailyTaskModel]) -> List[DailyTaskModel]:
        """Create a task for each recurring task that has none on its due date"""
        existing_ids = {task.recurring_task_id for task in existing}
        created = []
        for recurring_task in recurring_tasks:
            if recurring_task.task_id in existing_ids:
                continue
            try:
                task_data = self._create_daily_task_from_recurring(recurring_task, due_date.isoformat())
                created.append(self._daily_task_dal.create_daily_task(task_data))
            except Exception as e:
                # One bad task must not stop the others
                log_error("Failed to create daily task", error=str(e), recurring_task_id=recurring_task.task_id)
        return created
    
    def _create_daily_task_from_recurring(self, recurring_task, target_date: str) -> DailyTaskCreate:
        """
        Create DailyTaskCreate instance from recurring task template
        
        Args:
            recurring_task: RecurringTaskModel template
            target_date: Target date in YYYY-MM-DD format
            
        Returns:
            DailyTaskCreate instance ready for DAL
        """
        # For daily tasks 'due' is the time of day. For others it is a weekday or date.
        due_time = recurring_task.due if recurring_task.frequency == "Daily" else recurring_task.time_of_day
        
        return DailyTaskCreate(
            task_name=recurring_task.task_name,
            assigned_to=recurring_task.assigned_to,
            recurring_task_id=recurring_task.task_id,
            date=target_date,
            due_time=due_time,
            status="Pending",  # All generated tasks start as Pending
            category=recurring_task.category,
            overdue_when=recurring_task.overdue_when,
            keep_days=recurring_task.keep_days,
            can_be_late=recurring_task.frequency != "Once" or recurring_task.start_date is not None
        )