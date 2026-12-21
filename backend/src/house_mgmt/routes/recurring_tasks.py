"""
Recurring Task API routes
Following Best-practices.md: API → Service → DAL architecture
"""
from typing import List
from fastapi import APIRouter, HTTPException, Request, status
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from models.recurring_task import RecurringTaskCreate, RecurringTaskModel
from models.task_form import TaskEdit, TaskForm
from services.recurring_task_service import RecurringTaskService
from utils.logging import log_info, log_error

router = APIRouter(prefix="/api", tags=["recurring-tasks"])

# Initialize service
recurring_task_service = RecurringTaskService()


@router.post("/recurring-tasks", status_code=status.HTTP_201_CREATED)
async def create_recurring_task(
    request: Request,
    task_data: RecurringTaskCreate
) -> RecurringTaskModel:
    """
    Create a new recurring task
    
    Args:
        request: FastAPI request object (for correlation ID)
        task_data: Validated recurring task data
        
    Returns:
        Created recurring task with timestamps
        
    Raises:
        HTTPException: 422 for validation errors, 500 for internal errors
    """
    correlation_id = getattr(request.state, 'correlation_id', None)
    
    try:
        log_info(
            "create_recurring_task_requested",
            task_name=task_data.task_name,
            assigned_to=task_data.assigned_to,
            frequency=task_data.frequency,
            correlation_id=correlation_id
        )
        
        # Create via service layer
        result = recurring_task_service.create_recurring_task(task_data)
        
        log_info(
            "create_recurring_task_success",
            task_id=result.task_id,
            task_name=result.task_name,
            correlation_id=correlation_id
        )
        
        return result
        
    except ValueError as e:
        # Business logic validation errors
        log_error(
            "create_recurring_task_validation_error",
            error=str(e),
            correlation_id=correlation_id
        )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(e)
        )
        
    except Exception as e:
        # Internal server errors
        log_error(
            "create_recurring_task_internal_error",
            error=str(e),
            error_type=type(e).__name__,
            correlation_id=correlation_id
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while creating the recurring task"
        )


@router.post("/tasks", status_code=status.HTTP_201_CREATED)
async def create_tasks(request: Request, form: TaskForm) -> List[RecurringTaskModel]:
    """
    Create a one-time or repeating task for one or more people, or for House.
    Each person gets a separate task.
    
    Raises:
        HTTPException: 422 for validation errors, 500 for internal errors
    """
    correlation_id = getattr(request.state, 'correlation_id', None)
    try:
        return recurring_task_service.create_from_form(form)
    except ValueError as e:
        log_error("create_tasks_validation_error", error=str(e), correlation_id=correlation_id)
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))
    except Exception as e:
        log_error("create_tasks_internal_error", error=str(e), error_type=type(e).__name__, correlation_id=correlation_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while creating the task"
        )


@router.put("/tasks/{task_id}")
async def update_task(request: Request, task_id: str, form: TaskEdit) -> RecurringTaskModel:
    """
    Update a one-time or repeating task from the task form

    Raises:
        HTTPException: 404 if not found, 422 for validation errors, 500 for internal errors
    """
    correlation_id = getattr(request.state, 'correlation_id', None)
    try:
        result = recurring_task_service.update_from_form(task_id, form)
    except ValueError as e:
        log_error("update_task_validation_error", task_id=task_id, error=str(e), correlation_id=correlation_id)
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))
    except Exception as e:
        log_error("update_task_internal_error", task_id=task_id, error=str(e), error_type=type(e).__name__, correlation_id=correlation_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while updating the task"
        )
    if result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="This task no longer exists")
    return result


@router.get("/recurring-tasks/{task_id}")
async def get_recurring_task(
    request: Request,
    task_id: str
) -> RecurringTaskModel:
    """
    Get recurring task by ID
    
    Args:
        request: FastAPI request object (for correlation ID)
        task_id: Recurring task UUID
        
    Returns:
        Recurring task data
        
    Raises:
        HTTPException: 404 if not found, 500 for internal errors
    """
    correlation_id = getattr(request.state, 'correlation_id', None)
    
    try:
        log_info(
            "get_recurring_task_requested",
            task_id=task_id,
            correlation_id=correlation_id
        )
        
        # Retrieve via service layer
        result = recurring_task_service.get_recurring_task_by_id(task_id)
        
        if result is None:
            log_info(
                "get_recurring_task_not_found",
                task_id=task_id,
                correlation_id=correlation_id
            )
            return JSONResponse(
                status_code=status.HTTP_404_NOT_FOUND,
                content={"error": "Recurring task not found"}
            )
        
        log_info(
            "get_recurring_task_success",
            task_id=task_id,
            task_name=result.task_name,
            correlation_id=correlation_id
        )
        
        return result
        
    except Exception as e:
        # Internal server errors
        log_error(
            "get_recurring_task_internal_error",
            error=str(e),
            error_type=type(e).__name__,
            task_id=task_id,
            correlation_id=correlation_id
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while retrieving the recurring task"
        )


@router.get("/recurring-tasks")
async def get_all_recurring_tasks(request: Request) -> List[RecurringTaskModel]:
    """
    Get all recurring tasks
    
    Args:
        request: FastAPI request object (for correlation ID)
        
    Returns:
        List of all recurring tasks
        
    Raises:
        HTTPException: 500 for internal errors
    """
    correlation_id = getattr(request.state, 'correlation_id', None)
    
    try:
        log_info(
            "get_all_recurring_tasks_requested",
            correlation_id=correlation_id
        )
        
        # Retrieve via service layer
        results = recurring_task_service.get_all_recurring_tasks()
        
        log_info(
            "get_all_recurring_tasks_success",
            count=len(results),
            correlation_id=correlation_id
        )
        
        return results
        
    except Exception as e:
        # Internal server errors
        log_error(
            "get_all_recurring_tasks_internal_error",
            error=str(e),
            error_type=type(e).__name__,
            correlation_id=correlation_id
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while retrieving recurring tasks"
        )

@router.put("/recurring-tasks/{task_id}")
async def update_recurring_task(
    request: Request,
    task_id: str,
    task_data: RecurringTaskCreate
) -> RecurringTaskModel:
    """
    Update an existing recurring task
    
    Args:
        request: FastAPI request object (for correlation ID)
        task_id: UUID of the recurring task to update
        task_data: Validated recurring task update data
        
    Returns:
        Updated recurring task with new timestamps
        
    Raises:
        HTTPException: 404 if task not found, 422 for validation errors, 500 for internal errors
    """
    correlation_id = getattr(request.state, 'correlation_id', None)
    
    try:
        log_info(
            "update_recurring_task_requested",
            task_id=task_id,
            task_name=task_data.task_name,
            assigned_to=task_data.assigned_to,
            frequency=task_data.frequency,
            correlation_id=correlation_id
        )
        
        # Update via service layer
        result = recurring_task_service.update_recurring_task(task_id, task_data)
        
        log_info(
            "update_recurring_task_success",
            task_id=result.task_id,
            task_name=result.task_name,
            correlation_id=correlation_id
        )
        
        return result
        
    except ValueError as e:
        # Business logic validation errors (task not found, etc.)
        log_error(
            "update_recurring_task_validation_error",
            task_id=task_id,
            error=str(e),
            correlation_id=correlation_id
        )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recurring task not found"
        )
        
    except Exception as e:
        # Unexpected errors
        log_error(
            "update_recurring_task_internal_error",
            task_id=task_id,
            error=str(e),
            error_type=type(e).__name__,
            correlation_id=correlation_id
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while updating the recurring task"
        )


@router.delete("/recurring-tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_recurring_task(
    request: Request,
    task_id: str
):
    """
    Delete a recurring task
    
    Args:
        request: FastAPI request object (for correlation ID)
        task_id: UUID of the recurring task to delete
        
    Returns:
        204 No Content on successful deletion
        
    Raises:
        HTTPException: 404 if task not found, 500 for internal errors
    """
    correlation_id = getattr(request.state, 'correlation_id', None)
    
    try:
        log_info(
            "delete_recurring_task_requested",
            task_id=task_id,
            correlation_id=correlation_id
        )
        
        # Delete via service layer
        recurring_task_service.delete_recurring_task(task_id)
        
        log_info(
            "delete_recurring_task_success",
            task_id=task_id,
            correlation_id=correlation_id
        )
        
        # 204 No Content - successful deletion
        return
        
    except ValueError as e:
        # Business logic errors (not found, etc.)
        log_error(
            "delete_recurring_task_not_found",
            task_id=task_id,
            error=str(e),
            correlation_id=correlation_id
        )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recurring task not found"
        )
        
    except Exception as e:
        # Unexpected errors
        log_error(
            "delete_recurring_task_internal_error",
            task_id=task_id,
            error=str(e),
            error_type=type(e).__name__,
            correlation_id=correlation_id
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while deleting the recurring task"
        )