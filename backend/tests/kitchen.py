"""
A test kitchen: drives the app through days, the way the scheduled jobs and tablets do.
Times are in the kitchen's timezone (America/New_York).
"""
from datetime import datetime
from unittest.mock import patch

import boto3
import pytest
from fastapi.testclient import TestClient
from moto import mock_aws

from dal.daily_task_dal import DailyTaskDAL
from dal.recurring_task_dal import RecurringTaskDAL
from lambdas.task_status_handler import scan_and_update_overdue_tasks, scan_and_update_pending_tasks
from models.recurring_task import RecurringTaskCreate
from services.daily_task_generation_service import DailyTaskGenerationService
from utils.schedule import KITCHEN_TZ

TABLE = 'house-mgmt-test'
BOB = '8a39a73f-4986-4195-b57b-e5180f78bf61'
SADIE = 'dfb68cca-488b-40e3-8bc1-cb993d3d1ba8'


class Kitchen:
    """Drives the app through days, the way the scheduled jobs and tablets do"""

    def __init__(self):
        self.dal = DailyTaskDAL(TABLE)
        self.recurring = RecurringTaskDAL(TABLE)
        self.service = DailyTaskGenerationService(TABLE)
        self.now = None

    def define(self, name, frequency, due=None, created='2026-01-01', **extra):
        fields = dict(task_name=name, assigned_to=BOB, frequency=frequency, due=due, category='Other', status='Active')
        task = self.recurring.create_recurring_task(RecurringTaskCreate(**{**fields, **extra}))
        stamp = f'{created}T12:00:00+00:00'
        self.recurring.table.update_item(
            Key={'PK': 'RECURRING', 'SK': f'TASK#{task.task_id}'},
            UpdateExpression='SET created_at = :t, updated_at = :t', ExpressionAttributeValues={':t': stamp})
        return self.recurring.get_recurring_task_by_id(task.task_id)

    def at(self, text):
        self.now = KITCHEN_TZ.localize(datetime.strptime(text, '%Y-%m-%d %H:%M'))
        return self

    def hourly_job(self):
        self.service.create_missing_tasks(self.now)
        self.service.remove_finished_one_time_tasks(self.now)
        scan_and_update_pending_tasks(self.dal, self.now)
        scan_and_update_overdue_tasks(self.dal, self.now)

    def screen(self):
        return self.service.get_tasks_for_screen(self.now)

    def names(self):
        return sorted(t.task_name for t in self.screen())

    def only(self):
        tasks = self.screen()
        assert len(tasks) == 1, [(t.task_name, t.date) for t in tasks]
        return tasks[0]

    def finish(self, task):
        return self.dal.update_daily_task_status(task.task_id, 'Completed', completed_at=self.now)


@pytest.fixture
def kitchen(monkeypatch):
    monkeypatch.setenv('DYNAMODB_TABLE', TABLE)
    with mock_aws():
        boto3.resource('dynamodb', region_name='us-east-1').create_table(
            TableName=TABLE,
            KeySchema=[{'AttributeName': 'PK', 'KeyType': 'HASH'}, {'AttributeName': 'SK', 'KeyType': 'RANGE'}],
            AttributeDefinitions=[{'AttributeName': n, 'AttributeType': 'S'} for n in ('PK', 'SK', 'GSI1PK', 'GSI1SK')],
            GlobalSecondaryIndexes=[{
                'IndexName': 'GSI1', 'Projection': {'ProjectionType': 'ALL'},
                'KeySchema': [{'AttributeName': 'GSI1PK', 'KeyType': 'HASH'}, {'AttributeName': 'GSI1SK', 'KeyType': 'RANGE'}]}],
            BillingMode='PAY_PER_REQUEST')
        yield Kitchen()


@pytest.fixture
def api(kitchen):
    from main import app
    from routes import recurring_tasks
    from services.recurring_task_service import RecurringTaskService
    with patch.object(recurring_tasks, 'recurring_task_service', RecurringTaskService()):
        yield TestClient(app)


def today():
    return datetime.now(KITCHEN_TZ)


def body(**extra):
    return {**dict(task_name='Sweep', assigned_to=BOB, frequency='Daily', due='Morning', category='Hygiene',
                   status='Active'), **extra}


def listed(api):
    response = api.get('/api/daily-tasks', params={'date': today().date().isoformat()})
    assert response.status_code == 200
    return response.json()


@pytest.fixture
def members(api):
    from routes import family_members
    from services.family_member_service import FamilyMemberService
    with patch.object(family_members, 'family_service', FamilyMemberService()):
        yield [api.post('/api/family-members', json=dict(name=name, member_type='Person', status='Active')).json()['member_id']
               for name in ('Bob', 'Marjorie')]
