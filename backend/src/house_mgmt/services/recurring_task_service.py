"""
Recurring Task Service Layer
Following Best-practices.md: API → Service → DAL separation
"""
from typing import List, Optional
from models.recurring_task import HOUSE, RecurringTaskCreate, RecurringTaskModel
from models.task_form import TaskEdit, TaskForm
from datetime import datetime, timezone
from dal.family_member_dal import FamilyMemberDAL
from dal.recurring_task_dal import RecurringTaskDAL
from services.daily_task_generation_service import DailyTaskGenerationService
from utils.logging import log_info, log_error


class RecurringTaskService:
    """
    Service layer for recurring task business logic
    
    Responsibilities:
    - Business rule validation
    - Coordinate between API and DAL layers
    - Handle service-level error scenarios
    - Logging business events
    """
    
    def __init__(self, dal: Optional[RecurringTaskDAL] = None) -> None:
        """
        Initialize service with DAL dependency injection
        
        Args:
            dal: Recurring task DAL instance (defaults to new instance)
        """
        self._dal = dal or RecurringTaskDAL()
    
    def _update_todays_tasks(
        self,
        before: Optional[RecurringTaskModel],
        after: Optional[RecurringTaskModel]
    ) -> None:
        """
        Show a new, edited or deleted recurring task on today's list right away.
        The change itself is already saved, so a failure here is logged, not raised.
        The hourly job adds anything still missing.
        """
        try:
            service = DailyTaskGenerationService(table_name=self._dal.table_name)
            now = datetime.now(timezone.utc)
            if before:
                service.apply_definition_change(before, after, now)
            elif after and after.status == "Active":
                service.create_missing_tasks(now, only=after)
        except Exception as e:
            log_error("Failed to update today's tasks", error=str(e), task_id=(after or before).task_id)
    
    def create_recurring_task(self, task_data: RecurringTaskCreate) -> RecurringTaskModel:
        """
        Create a new recurring task with business validation
        
        Args:
            task_data: Validated recurring task creation data
            
        Returns:
            Created recurring task with generated ID and timestamps
            
        Raises:
            ValueError: For business rule violations
            RuntimeError: For unexpected persistence errors
        """
        try:
            log_info(
                "recurring_task_service_create_started",
                task_name=task_data.task_name,
                assigned_to=task_data.assigned_to,
                frequency=task_data.frequency
            )
            
            # Business rule: Could add additional validations here
            # For example: Check that assigned_to family member exists, task limit checks, etc.
            
            # Delegate to DAL
            result = self._dal.create_recurring_task(task_data)
            self._update_todays_tasks(None, result)
            
            log_info(
                "recurring_task_service_create_completed",
                task_id=result.task_id,
                task_name=result.task_name
            )
            
            return result
            
        except ValueError as e:
            # Re-raise validation errors from DAL
            log_error(
                "recurring_task_service_create_validation_error",
                error=str(e),
                task_name=task_data.task_name
            )
            raise
            
        except Exception as e:
            # Handle and log unexpected errors
            log_error(
                "recurring_task_service_create_unexpected_error",
                error=str(e),
                error_type=type(e).__name__,
                task_name=task_data.task_name
            )
            raise RuntimeError("Failed to create recurring task") from e
    
    def create_from_form(self, form: TaskForm) -> List[RecurringTaskModel]:
        """
        Create a separate task for each person on the form. Either all are saved or none,
        so trying again after a failure cannot make duplicates.
        
        Raises:
            ValueError: If someone on the form is not a family member
            RuntimeError: For database errors
        """
        self._check_assignees(form)
        
        created = self._dal.create_recurring_tasks(form.to_recurring_tasks())
        for task in created:
            self._update_todays_tasks(None, task)
        log_info("recurring_task_service_create_from_form_completed", count=len(created))
        return created
    
    def update_from_form(self, task_id: str, form: TaskEdit) -> Optional[RecurringTaskModel]:
        """
        Update a task from the form. Returns None if the task does not exist.

        Raises:
            ValueError: If the person on the form is not a family member
        """
        if self._dal.get_recurring_task_by_id(task_id) is None:
            return None
        self._check_assignees(form)
        return self.update_recurring_task(task_id, form.to_recurring_task())

    def _check_assignees(self, form: TaskForm) -> None:
        if form.assignees != [HOUSE]:
            known = {member.member_id for member in FamilyMemberDAL(self._dal.table_name).get_all_family_members()}
            if not known.issuperset(form.assignees):
                raise ValueError("Family member not found")

    def get_recurring_task_by_id(self, task_id: str) -> Optional[RecurringTaskModel]:
        """
        Retrieve recurring task by ID
        
        Args:
            task_id: Unique recurring task identifier
            
        Returns:
            Recurring task if found, None otherwise (caller handles 404)
            
        Raises:
            RuntimeError: For unexpected persistence errors only
        """
        try:
            log_info(
                "recurring_task_service_get_by_id_started",
                task_id=task_id
            )
            
            # Delegate to DAL - let it return None for not found
            result = self._dal.get_recurring_task_by_id(task_id)
            
            if result:
                log_info(
                    "recurring_task_service_get_by_id_found",
                    task_id=task_id,
                    task_name=result.task_name
                )
            else:
                log_info(
                    "recurring_task_service_get_by_id_not_found",
                    task_id=task_id
                )
            
            # Return None - let the API layer handle 404 response
            return result
            
        except Exception as e:
            # Handle and log unexpected errors only
            log_error(
                "recurring_task_service_get_by_id_unexpected_error",
                error=str(e),
                error_type=type(e).__name__,
                task_id=task_id
            )
            raise RuntimeError("Failed to retrieve recurring task") from e
    
    def get_all_recurring_tasks(self) -> List[RecurringTaskModel]:
        """
        Retrieve all recurring tasks
        
        Returns:
            List of all recurring tasks (empty list if none exist)
            
        Raises:
            RuntimeError: For unexpected persistence errors
        """
        try:
            log_info("recurring_task_service_get_all_started")
            
            # Delegate to DAL
            results = self._dal.get_all_recurring_tasks()
            
            log_info(
                "recurring_task_service_get_all_completed",
                count=len(results)
            )
            
            return results
            
        except Exception as e:
            # Handle and log unexpected errors
            log_error(
                "recurring_task_service_get_all_unexpected_error",
                error=str(e),
                error_type=type(e).__name__
            )
            raise RuntimeError("Failed to retrieve recurring tasks") from e
        
    def update_recurring_task(self, task_id: str, task_data: RecurringTaskCreate) -> RecurringTaskModel:
        """
        Update an existing recurring task
        
        Args:
            task_id: UUID of the recurring task to update
            task_data: Validated recurring task update data
            
        Returns:
            Updated recurring task with new timestamps
            
        Raises:
            ValueError: If recurring task not found
            Exception: For database errors
        """
        try:
            log_info(
                "recurring_task_service_update_started",
                task_id=task_id,
                task_name=task_data.task_name,
                assigned_to=task_data.assigned_to,
                frequency=task_data.frequency
            )
            
            # Check if task exists first
            try:
                existing_task = self._dal.get_recurring_task_by_id(task_id)
            except ValueError:
                log_error(
                    "recurring_task_service_update_not_found",
                    task_id=task_id
                )
                raise ValueError(f"Recurring task not found: {task_id}")
            
            # Update via DAL
            updated_task = self._dal.update_recurring_task(task_id, task_data)
            self._update_todays_tasks(existing_task, updated_task)
            
            log_info(
                "recurring_task_service_update_success",
                task_id=updated_task.task_id,
                task_name=updated_task.task_name,
                updated_at=updated_task.updated_at.isoformat()
            )
            
            return updated_task
            
        except ValueError:
            # Re-raise validation errors (task not found)
            raise
        except Exception as e:
            log_error(
                "recurring_task_service_update_error",
                task_id=task_id,
                error=str(e),
                error_type=type(e).__name__
            )
            raise


    def delete_recurring_task(self, task_id: str) -> None:
        """
        Delete a recurring task
        
        Args:
            task_id: UUID of the recurring task to delete
            
        Raises:
            ValueError: If recurring task not found
            Exception: For database errors
        """
        try:
            log_info(
                "recurring_task_service_delete_started",
                task_id=task_id
            )
            
            # Check if task exists first
            existing_task = self._dal.get_recurring_task_by_id(task_id)
            if existing_task is None:
                log_error("recurring_task_service_delete_not_found", task_id=task_id)
                raise ValueError(f"Recurring task not found: {task_id}")
            
            # Delete via DAL
            self._dal.delete_recurring_task(task_id)
            self._update_todays_tasks(existing_task, None)
            
            log_info(
                "recurring_task_service_delete_success",
                task_id=task_id,
                task_name=existing_task.task_name
            )
            
        except ValueError:
            # Re-raise validation errors
            raise
        except Exception as e:
            log_error(
                "recurring_task_service_delete_error",
                task_id=task_id,
                error=str(e),
                error_type=type(e).__name__
            )
            raise
