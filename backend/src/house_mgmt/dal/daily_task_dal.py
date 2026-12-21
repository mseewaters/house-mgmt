"""
Daily Task Data Access Layer with DynamoDB implementation
Following Best-practices.md: KeyConditionExpression (not scans), UTC timestamps, structured logging
Following technical design schema: PK = "DAILY#date", SK = "TASK#uuid"
"""
import boto3
import os
import re
from typing import List, Optional, Dict
from datetime import datetime, timedelta, timezone
from botocore.exceptions import ClientError
from models.daily_task import DailyTaskCreate, DailyTaskModel
from utils.logging import log_info, log_error
from utils.schedule import KITCHEN_TZ, kitchen_midnight

# Clear date for tasks that stay until they are done
NEVER_DAYS = 100 * 365

def calculate_due_time_in_timezone(task_date_kitchen, due_time_str):
    """
    Calculate the actual due time in kitchen timezone
    
    Args:
        task_date_kitchen: Localized datetime for the task date
        due_time_str: String like "Morning", "Evening", "9:00 AM", etc.
        
    Returns:
        Localized datetime representing the actual due time
    """
    due_time_lower = due_time_str.lower()
    
    # Default time mappings for common patterns
    if 'morning' in due_time_lower:
        # Morning tasks due at 12:00 PM (noon) kitchen time
        return task_date_kitchen.replace(hour=12, minute=0, second=0, microsecond=0)
    elif 'lunch' in due_time_lower:
        # Lunch tasks due at 1:00 PM kitchen time
        return task_date_kitchen.replace(hour=13, minute=0, second=0, microsecond=0)
    elif 'afternoon' in due_time_lower:
        # Afternoon tasks due at 6:00 PM kitchen time
        return task_date_kitchen.replace(hour=18, minute=0, second=0, microsecond=0)
    elif 'evening' in due_time_lower:
        # Evening tasks due at 11:00 PM kitchen time
        return task_date_kitchen.replace(hour=23, minute=0, second=0, microsecond=0)
    elif 'night' in due_time_lower:
        # Night tasks due at 2:00 AM next day kitchen time
        next_day = task_date_kitchen + timedelta(days=1)
        return next_day.replace(hour=2, minute=0, second=0, microsecond=0)
    else:
        # Try to parse specific time (e.g., "9:00 AM", "3:30 PM")
        time_match = re.match(r'(\d{1,2}):?(\d{0,2})\s*(AM|PM)', due_time_str, re.IGNORECASE)
        if time_match:
            hours, minutes, period = time_match.groups()
            hour = int(hours)
            minute = int(minutes) if minutes else 0
            
            if period.upper() == 'PM' and hour != 12:
                hour += 12
            elif period.upper() == 'AM' and hour == 12:
                hour = 0
                
            return task_date_kitchen.replace(hour=hour, minute=minute, second=0, microsecond=0)
        else:
            # Default: Morning (12:00 PM)
            return task_date_kitchen.replace(hour=12, minute=0, second=0, microsecond=0)
class DailyTaskDAL:
    """DAL for daily task operations with DynamoDB persistence"""
    
    def __init__(self, table_name: str = None) -> None:
        """
        Initialize DAL with DynamoDB table
        
        Args:
            table_name: DynamoDB table name. If None, uses environment variable
        """
        self.table_name = table_name or os.getenv('DYNAMODB_TABLE', 'house-mgmt-dev')
        
        # Initialize DynamoDB resource
        try:
            self.dynamodb = boto3.resource('dynamodb', region_name='us-east-1')
            self.table = self.dynamodb.Table(self.table_name)
            # Test if table exists
            self.table.table_status
            self.use_dynamodb = True
            log_info("DynamoDB connection established", table_name=self.table_name)
        except Exception as e:
            # Deployed, an empty in-memory store would look like "nothing to do"
            if os.getenv('AWS_LAMBDA_FUNCTION_NAME'):
                raise RuntimeError("Database is not available") from e
            # Fall back to in-memory storage - ALWAYS create fresh instance
            self.use_dynamodb = False
            self._stored_tasks = {}  # Fresh dictionary for each DAL instance
            log_info("Using in-memory storage fallback", error=str(e))
    
    def create_daily_task(self, task_data: DailyTaskCreate) -> DailyTaskModel:
        """
        Create a daily task. There is only ever one per recurring task and date, so if it
        already exists it is returned unchanged.
        
        Args:
            task_data: Validated Pydantic daily task creation data
            
        Returns:
            The new or existing DailyTaskModel
            
        Raises:
            RuntimeError: If unexpected error occurs
        """
        try:
            item = self._build_item(task_data)
            
            if self.use_dynamodb:
                try:
                    self.table.put_item(Item=item, ConditionExpression='attribute_not_exists(PK)')
                except ClientError as e:
                    if e.response['Error']['Code'] != 'ConditionalCheckFailedException':
                        raise
                    log_info("Daily task already exists", task_id=item['task_id'])
                    item = self._get_item(item['date'], item['task_id'])
            else:
                item = self._stored_tasks.setdefault(item['task_id'], item)
            
            log_info(
                "Daily task saved",
                task_id=item['task_id'],
                task_name=item['task_name'],
                assigned_to=item['assigned_to'],
                overdue_at=item['overdue_at'],
                clear_at=item['clear_at']
            )
            return self._item_to_model(item)
            
        except Exception as e:
            # Log full details, return generic message (Best-practices.md requirement)
            log_error(
                "Failed to create daily task",
                error=str(e),
                task_name=task_data.task_name if task_data else None
            )
            raise RuntimeError("An error occurred while creating the daily task")
    
    def replace_open_task(self, task: DailyTaskModel, task_data: DailyTaskCreate) -> None:
        """Apply an edited definition to a task that is not done. A finished task is left alone."""
        item = {
            **self._build_item(task_data),
            'SK': f'TASK#{task.task_id}',
            'task_id': task.task_id,
            'generated_at': task.generated_at.isoformat(),
            'created_at': task.created_at.isoformat()
        }
        self._write_unless_done(lambda condition: self.table.put_item(Item=item, **condition))
    
    def delete_open_task(self, task: DailyTaskModel) -> None:
        """Remove a task that is not done. A finished task is kept as history."""
        key = {'PK': f'DAILY#{task.date}', 'SK': f'TASK#{task.task_id}'}
        self._write_unless_done(lambda condition: self.table.delete_item(Key=key, **condition))
    
    def _write_unless_done(self, write) -> None:
        """Run a write that must lose to someone finishing the task at the same moment"""
        try:
            write({
                'ConditionExpression': '#status <> :done',
                'ExpressionAttributeNames': {'#status': 'status'},
                'ExpressionAttributeValues': {':done': 'Completed'}
            })
        except ClientError as e:
            if e.response['Error']['Code'] != 'ConditionalCheckFailedException':
                raise
    
    def _build_item(self, task_data: DailyTaskCreate) -> Dict:
        """DynamoDB item following technical design schema"""
        now = datetime.now(timezone.utc).isoformat()
        task_id = f'{task_data.date}_{task_data.recurring_task_id}'
        task_date = datetime.strptime(task_data.date, '%Y-%m-%d')
        
        # Localize again after setting the hour, so days when the clocks change are right
        due_at = calculate_due_time_in_timezone(KITCHEN_TZ.localize(task_date), task_data.due_time)
        due_at = KITCHEN_TZ.localize(due_at.replace(tzinfo=None))
        if task_data.due_time == 'Anytime':
            due_at = kitchen_midnight(task_date.date() + timedelta(days=1))
        keep_days = NEVER_DAYS if task_data.keep_days is None else task_data.keep_days
        clear_at = kitchen_midnight(task_date.date() + timedelta(days=keep_days + 1))
        if not task_data.can_be_late:
            due_at = clear_at
        
        return {
            'PK': f'DAILY#{task_data.date}',
            'SK': f'TASK#{task_id}',
            'GSI1PK': f'MEMBER#{task_data.assigned_to}',
            'GSI1SK': f'DAILY#{task_data.date}',
            'entity_type': 'daily_task',
            'task_id': task_id,
            'task_name': task_data.task_name,
            'assigned_to': task_data.assigned_to,
            'recurring_task_id': task_data.recurring_task_id,
            'date': task_data.date,
            'due_time': task_data.due_time,
            'status': task_data.status,
            'category': task_data.category,
            'overdue_when': task_data.overdue_when,
            'keep_days': task_data.keep_days,
            'completed_at': None,
            'generated_at': now,
            'overdue_at': due_at.astimezone(timezone.utc).isoformat(),
            'clear_at': clear_at.astimezone(timezone.utc).isoformat(),
            'created_at': now,
            'updated_at': now
        }
    
    def _get_item(self, date: str, task_id: str) -> Optional[Dict]:
        """Read one task by its full key"""
        response = self.table.get_item(Key={'PK': f'DAILY#{date}', 'SK': f'TASK#{task_id}'})
        return response.get('Item')
    
    def get_daily_task_by_id(self, task_id: str) -> Optional[DailyTaskModel]:
        """
        Retrieve daily task by ID
        
        Args:
            task_id: Task ID to retrieve
            
        Returns:
            DailyTaskModel if found, None otherwise
        """
        try:
            if self.use_dynamodb and re.match(r'\d{4}-\d{2}-\d{2}_', task_id):
                # The id starts with the date, so the full key is known
                item = self._get_item(task_id[:10], task_id)
                if not item:
                    return None
            elif self.use_dynamodb:
                # Older ids are a plain UUID without the date (PK), so these need a scan
                items = []
                scan_kwargs = {
                    'FilterExpression': 'task_id = :task_id',
                    'ExpressionAttributeValues': {':task_id': task_id}
                }
                response = self.table.scan(**scan_kwargs)
                items.extend(response.get('Items', []))

                # Paginate in case the table is larger than 1MB
                while 'LastEvaluatedKey' in response and not items:
                    response = self.table.scan(
                        **scan_kwargs,
                        ExclusiveStartKey=response['LastEvaluatedKey']
                    )
                    items.extend(response.get('Items', []))

                if not items:
                    return None
                item = items[0]
            else:
                # In-memory storage
                item = self._stored_tasks.get(task_id)
                if not item:
                    return None
            
            # Convert to model
            return self._item_to_model(item)
            
        except Exception as e:
            log_error("Failed to retrieve daily task", error=str(e), task_id=task_id)
            return None
    
    def get_daily_tasks_by_date(self, date: str) -> List[DailyTaskModel]:
        """
        Get all daily tasks for a specific date using KeyConditionExpression
        
        Args:
            date: Date in YYYY-MM-DD format
            
        Returns:
            List of DailyTaskModel for the specified date
        """
        try:
            if self.use_dynamodb:
                # Use KeyConditionExpression following Best-practices.md
                response = self.table.query(
                    KeyConditionExpression='PK = :pk AND begins_with(SK, :sk)',
                    ExpressionAttributeValues={
                        ':pk': f'DAILY#{date}',
                        ':sk': 'TASK#'
                    }
                )
                items = response.get('Items', [])
            else:
                # In-memory storage - filter by PK to match DynamoDB behavior
                target_pk = f'DAILY#{date}'
                items = [
                    item for item in self._stored_tasks.values()
                    if item.get('PK') == target_pk and item.get('SK', '').startswith('TASK#')
                ]
                
                # Debug logging to see what we're filtering
                log_info(
                    "Filtering daily tasks by date",
                    target_date=date,
                    target_pk=target_pk,
                    total_stored=len(self._stored_tasks),
                    matching_items=len(items),
                    all_pks=[item.get('PK') for item in self._stored_tasks.values()]
                )
            
            # Convert to models
            return [self._item_to_model(item) for item in items]
            
        except Exception as e:
            # An empty list would look like "all caught up"
            log_error("Failed to retrieve daily tasks by date", error=str(e), date=date)
            raise RuntimeError("An error occurred while retrieving daily tasks") from e
    
    def update_daily_task_status(self, task_id: str, status: str, completed_at: Optional[datetime] = None) -> Optional[DailyTaskModel]:
        """
        Update daily task status and completion timestamp
        
        Args:
            task_id: Task ID to update
            status: New status
            completed_at: Completion timestamp (if status is Completed), None to clear
            
        Returns:
            Updated DailyTaskModel if successful, None otherwise
        """
        try:
            # First get the current task to know its PK
            current_task = self.get_daily_task_by_id(task_id)
            if not current_task:
                return None
            
            now = datetime.now(timezone.utc)
            
            if self.use_dynamodb:
                # Update in DynamoDB
                update_expression = "SET #status = :status, updated_at = :updated_at, completed_at = :completed_at"
                expression_values = {
                    ':status': status,
                    ':updated_at': now.isoformat(),
                    ':completed_at': completed_at.isoformat() if completed_at else None  # Always set completed_at
                }
                expression_names = {'#status': 'status'}
                
                response = self.table.update_item(
                    Key={
                        'PK': f'DAILY#{current_task.date}',
                        'SK': f'TASK#{task_id}'
                    },
                    UpdateExpression=update_expression,
                    ExpressionAttributeValues=expression_values,
                    ExpressionAttributeNames=expression_names,
                    ReturnValues='ALL_NEW'
                )
                updated_item = response['Attributes']
            else:
                # Update in-memory storage
                item = self._stored_tasks[task_id]
                item['status'] = status
                item['updated_at'] = now.isoformat()
                item['completed_at'] = completed_at.isoformat() if completed_at else None  # Always set completed_at
                updated_item = item
            
            return self._item_to_model(updated_item)
            
        except Exception as e:
            log_error("Failed to update daily task status", error=str(e), task_id=task_id)
            return None
    
    def _item_to_model(self, item: Dict) -> DailyTaskModel:
        """Convert DynamoDB item to DailyTaskModel"""
        from datetime import datetime
        
        return DailyTaskModel(
            task_id=item['task_id'],
            task_name=item['task_name'],
            assigned_to=item['assigned_to'],
            recurring_task_id=item['recurring_task_id'],
            date=item['date'],
            due_time=item['due_time'],
            status=item['status'],
            category=item['category'],
            overdue_when=item['overdue_when'],
            keep_days=item.get('keep_days', 0),
            completed_at=datetime.fromisoformat(item['completed_at']) if item.get('completed_at') else None,
            generated_at=datetime.fromisoformat(item['generated_at']),
            overdue_at=datetime.fromisoformat(item['overdue_at']),
            clear_at=datetime.fromisoformat(item['clear_at']),
            created_at=datetime.fromisoformat(item['created_at']),
            updated_at=datetime.fromisoformat(item['updated_at'])
        )
    
    def uncomplete_daily_task(self, task_id: str) -> Optional[DailyTaskModel]:
        """
        Mark a daily task as uncompleted (revert to Pending status)
        """
        try:
            # First get the current task to find its date
            current_task = self.get_daily_task_by_id(task_id)
            if not current_task:
                return None
            
            now = datetime.now(timezone.utc)
            
            if self.use_dynamodb:
                # Update with explicit None for completed_at
                response = self.table.update_item(  # Use self.table, not self._get_table()
                    Key={
                        'PK': f'DAILY#{current_task.date}',
                        'SK': f'TASK#{task_id}'
                    },
                    UpdateExpression='SET #status = :status, completed_at = :completed_at, updated_at = :updated_at',
                    ExpressionAttributeNames={'#status': 'status'},
                    ExpressionAttributeValues={
                        ':status': 'Pending',
                        ':completed_at': None,  # Explicitly set to None
                        ':updated_at': now.isoformat()
                    },
                    ReturnValues='ALL_NEW'
                )
                
                # Convert response to model
                updated_item = response['Attributes']
                return self._item_to_model(updated_item)
            else:
                # Handle in-memory storage
                item = self._stored_tasks[task_id]
                item['status'] = 'Pending'
                item['completed_at'] = None
                item['updated_at'] = now.isoformat()
                return self._item_to_model(item)
                
        except Exception as e:
            log_error("daily_task_uncomplete_failed", task_id=task_id, error=str(e))
            return None
        
  