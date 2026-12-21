"""
Unfinished tasks: what carries over, what expires, and what must never double up.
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
from lambdas.task_status_handler import (
    lambda_handler as hourly_handler,
    scan_and_update_overdue_tasks,
    scan_and_update_pending_tasks,
)
from models.recurring_task import RecurringTaskCreate
from services.daily_task_generation_service import DailyTaskGenerationService
from utils.schedule import KITCHEN_TZ, latest_due_date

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

    def define(self, name, frequency, due, created='2026-01-01', **extra):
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


# --- Daily tasks ---

def test_missed_daily_pill_never_doubles_up(kitchen):
    kitchen.define('Pills', 'Daily', 'Morning', keep_days=5)  # a stray setting must not matter
    kitchen.at('2026-12-20 01:00').hourly_job()
    kitchen.at('2026-12-21 00:00').hourly_job()
    assert kitchen.only().date == '2026-12-21'
    assert [t.status for t in kitchen.dal.get_daily_tasks_by_date('2026-12-20')] == ['Cleared']


def test_unfinished_pill_leaves_the_screen_at_midnight_even_before_any_job_runs(kitchen):
    kitchen.define('Pills', 'Daily', 'Morning')
    kitchen.at('2026-12-20 01:00').hourly_job()
    assert kitchen.at('2026-12-21 00:00').screen() == []


# --- Chores ---

def test_missed_litter_box_stays_for_3_days_then_expires(kitchen):
    kitchen.define('Clean litter box', 'Weekly', 'Saturday')  # no setting saved: weekly means 3 days
    kitchen.at('2026-12-19 01:00').hourly_job()
    assert kitchen.only().days_late == 0
    for day, late in (('20', 1), ('21', 2), ('22', 3)):
        kitchen.at(f'2026-12-{day} 09:00').hourly_job()
        task = kitchen.only()
        assert (task.date, task.days_late) == ('2026-12-19', late)
        assert task.overdue_at <= kitchen.now
    kitchen.at('2026-12-23 00:00').hourly_job()
    assert kitchen.screen() == []
    assert [t.status for t in kitchen.dal.get_daily_tasks_by_date('2026-12-19')] == ['Cleared']


def test_flea_treatment_as_admin_saves_it_appears_on_the_1st_and_expires_after_a_week(kitchen):
    kitchen.define('Flea treatment', 'Monthly', '1st')
    assert kitchen.at('2026-12-31 12:00').screen() == []
    kitchen.at('2027-01-01 01:00').hourly_job()
    assert kitchen.names() == ['Flea treatment']
    kitchen.at('2027-01-08 23:00').hourly_job()
    assert kitchen.only().days_late == 7
    kitchen.at('2027-01-09 00:00').hourly_job()
    assert kitchen.screen() == []


def test_keep_for_setting_is_used(kitchen):
    kitchen.define('Pill setup', 'Weekly', 'Sunday', keep_days=1)
    kitchen.at('2026-12-20 01:00').hourly_job()
    assert kitchen.at('2026-12-21 23:59').names() == ['Pill setup']
    assert kitchen.at('2026-12-22 00:00').screen() == []


def test_next_one_replaces_an_unfinished_one(kitchen):
    kitchen.define('Vacuum', 'Weekly', 'Saturday', keep_days=14)
    kitchen.at('2026-12-19 01:00').hourly_job()
    kitchen.at('2026-12-26 01:00').hourly_job()
    task = kitchen.only()
    assert (task.date, task.days_late) == ('2026-12-26', 0)


def test_late_chore_shows_as_done_that_day_then_leaves(kitchen):
    kitchen.define('Clean litter box', 'Weekly', 'Saturday')
    kitchen.at('2026-12-19 01:00').hourly_job()
    kitchen.at('2026-12-21 10:00').finish(kitchen.at('2026-12-21 10:00').only())
    done = kitchen.only()
    assert (done.status, done.days_late) == ('Completed', 0)
    assert kitchen.at('2026-12-22 09:00').screen() == []


def test_done_then_undone_goes_back_to_late(kitchen):
    kitchen.define('Clean litter box', 'Weekly', 'Saturday')
    kitchen.at('2026-12-19 01:00').hourly_job()
    task = kitchen.at('2026-12-21 10:00').only()
    kitchen.finish(task)
    kitchen.dal.uncomplete_daily_task(task.task_id)
    kitchen.hourly_job()
    again = kitchen.only()
    assert (again.task_id, again.days_late, again.completed_at) == (task.task_id, 2, None)


def test_finishing_one_pets_task_leaves_the_other(kitchen):
    kitchen.define('Bath', 'Weekly', 'Monday')
    kitchen.define('Bath', 'Weekly', 'Monday', assigned_to=SADIE)
    kitchen.at('2026-12-21 01:00').hourly_job()
    kitchen.finish(next(t for t in kitchen.screen() if t.assigned_to == SADIE))
    assert {t.assigned_to: t.status == 'Completed' for t in kitchen.screen()} == {BOB: False, SADIE: True}


# --- Scheduled jobs ---

def test_running_the_jobs_repeatedly_makes_no_duplicates(kitchen):
    kitchen.define('Pills', 'Daily', 'Morning')
    kitchen.define('Clean litter box', 'Weekly', 'Monday')
    kitchen.at('2026-12-21 01:00')
    for _ in range(3):
        kitchen.service.generate_daily_tasks_for_date('2026-12-21')
        kitchen.hourly_job()
    assert kitchen.names() == ['Clean litter box', 'Pills']


def test_two_jobs_at_the_same_moment_make_one_task(kitchen):
    kitchen.define('Pills', 'Daily', 'Morning')
    with patch.object(DailyTaskDAL, 'get_daily_tasks_by_date', return_value=[]):  # neither sees the other's work
        kitchen.service.generate_daily_tasks_for_date('2026-12-21')
        kitchen.service.generate_daily_tasks_for_date('2026-12-21')
    assert len(kitchen.dal.get_daily_tasks_by_date('2026-12-21')) == 1


def test_a_finished_task_is_not_reset_by_a_duplicate_job(kitchen):
    kitchen.define('Pills', 'Daily', 'Morning')
    kitchen.at('2026-12-21 08:00').hourly_job()
    kitchen.finish(kitchen.only())
    with patch.object(DailyTaskDAL, 'get_daily_tasks_by_date', return_value=[]):
        kitchen.service.generate_daily_tasks_for_date('2026-12-21')
    assert kitchen.only().status == 'Completed'


def test_missed_day_is_recovered(kitchen):
    kitchen.define('Pills', 'Daily', 'Morning')
    kitchen.define('Clean litter box', 'Weekly', 'Saturday')
    kitchen.at('2026-12-20 08:00').hourly_job()  # nothing ran on Saturday
    assert kitchen.names() == ['Clean litter box', 'Pills']
    assert kitchen.dal.get_daily_tasks_by_date('2026-12-19')[0].task_name == 'Clean litter box'


def test_one_bad_definition_does_not_stop_the_rest(kitchen):
    bad = kitchen.define('Broken', 'Daily', 'Morning')
    kitchen.define('Pills', 'Daily', 'Morning')
    kitchen.recurring.table.update_item(
        Key={'PK': 'RECURRING', 'SK': f'TASK#{bad.task_id}'},
        UpdateExpression='SET category = :c', ExpressionAttributeValues={':c': 'Nonsense'})
    kitchen.at('2026-12-21 01:00').hourly_job()
    assert kitchen.names() == ['Pills']


def test_hourly_lambda_creates_missing_tasks(kitchen):
    kitchen.define('Pills', 'Daily', 'Morning')
    assert hourly_handler({}, None)['statusCode'] == 200
    kitchen.now = datetime.now(KITCHEN_TZ)
    assert kitchen.names() == ['Pills']


# --- Clocks and dates ---

@pytest.mark.parametrize('day', ['2026-03-08', '2026-11-01'])
def test_clock_changes_keep_noon_and_midnight_right(kitchen, day):
    kitchen.define('Pills', 'Daily', 'Morning')
    kitchen.at(f'{day} 04:00').hourly_job()
    task = kitchen.only()
    assert task.overdue_at.astimezone(KITCHEN_TZ).strftime('%Y-%m-%d %H:%M') == f'{day} 12:00'
    assert task.clear_at.astimezone(KITCHEN_TZ).strftime('%H:%M') == '00:00'


def test_9_pm_is_still_today(kitchen):
    kitchen.define('Pills', 'Daily', 'Evening')
    kitchen.at('2026-12-21 21:00').hourly_job()
    assert kitchen.only().date == '2026-12-21'


@pytest.mark.parametrize('frequency,due,on,expected', [
    ('Daily', 'Morning', '2026-12-21', '2026-12-21'),
    ('Weekly', 'Monday', '2026-12-21', '2026-12-21'),
    ('Weekly', 'tuesday', '2026-12-21', '2026-12-15'),
    ('Monthly', '1st', '2026-12-01', '2026-12-01'),
    ('Monthly', '15th', '2027-01-03', '2026-12-15'),
    ('Monthly', '15', '2026-12-21', '2026-12-15'),
    ('Monthly', '30', '2026-12-21', None),
    ('Monthly', 'abc', '2026-12-21', None),
    ('Weekly', 'Someday', '2026-12-21', None),
    ('Yearly', '1', '2026-12-21', None),
])
def test_latest_due_date(frequency, due, on, expected):
    result = latest_due_date(frequency, due, datetime.strptime(on, '%Y-%m-%d').date())
    assert (result and result.isoformat()) == expected


# --- Failures ---

def test_database_error_is_not_reported_as_no_tasks(kitchen):
    with patch.object(kitchen.dal.table, 'query', side_effect=RuntimeError('throttled')):
        with pytest.raises(RuntimeError):
            kitchen.dal.get_daily_tasks_by_date('2026-12-21')


@pytest.mark.parametrize('path', ['dal.daily_task_dal.DailyTaskDAL', 'dal.recurring_task_dal.RecurringTaskDAL',
                                  'dal.family_member_dal.FamilyMemberDAL'])
def test_deployed_app_never_falls_back_to_empty_memory(monkeypatch, path):
    import importlib
    module, name = path.rsplit('.', 1)
    dal_class = getattr(importlib.import_module(module), name)
    monkeypatch.setenv('AWS_LAMBDA_FUNCTION_NAME', 'house-mgmt-api')
    with mock_aws(), pytest.raises(RuntimeError):
        dal_class('missing-table')


# --- API ---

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


def test_new_task_due_today_appears_right_away(api, kitchen):
    kitchen.define('Pills', 'Daily', 'Morning')
    kitchen.service.generate_daily_tasks_for_date(today().date().isoformat())
    created = api.post('/api/recurring-tasks', json=body())
    assert created.status_code == 201
    assert created.json()['keep_days'] == 0
    assert sorted(t['task_name'] for t in listed(api)) == ['Pills', 'Sweep']


def test_new_task_due_another_day_does_not_start_out_late(api):
    from datetime import timedelta
    yesterday = (today() - timedelta(days=1)).strftime('%A')
    assert api.post('/api/recurring-tasks', json=body(frequency='Weekly', due=yesterday)).status_code == 201
    assert listed(api) == []


def test_editing_updates_the_open_task(api):
    task = api.post('/api/recurring-tasks', json=body()).json()
    api.put(f"/api/recurring-tasks/{task['task_id']}", json=body(task_name='Mop', due='Evening', assigned_to=SADIE))
    [shown] = listed(api)
    assert (shown['task_name'], shown['due_time'], shown['assigned_to']) == ('Mop', 'Evening', SADIE)


def test_editing_a_carried_over_chore_keeps_it(api, kitchen):
    from datetime import timedelta
    saturday = today() - timedelta(days=1)
    chore = kitchen.define('Litter', 'Weekly', saturday.strftime('%A'))
    kitchen.service.create_missing_tasks(saturday)
    api.put(f'/api/recurring-tasks/{chore.task_id}',
            json=body(task_name='Litter box', frequency='Weekly', due=chore.due, keep_days=5))
    [shown] = listed(api)
    assert (shown['task_name'], shown['days_late'], shown['keep_days']) == ('Litter box', 1, 5)


def test_editing_never_changes_a_finished_task(api):
    task = api.post('/api/recurring-tasks', json=body()).json()
    api.put(f"/api/daily-tasks/{listed(api)[0]['task_id']}/complete")
    api.put(f"/api/recurring-tasks/{task['task_id']}", json=body(task_name='Mop'))
    [shown] = listed(api)
    assert (shown['task_name'], shown['status']) == ('Sweep', 'Completed')


@pytest.mark.parametrize('finished', [False, True])
def test_deleting_removes_open_tasks_but_keeps_history(api, finished):
    task = api.post('/api/recurring-tasks', json=body()).json()
    if finished:
        api.put(f"/api/daily-tasks/{listed(api)[0]['task_id']}/complete")
    assert api.delete(f"/api/recurring-tasks/{task['task_id']}").status_code == 204
    assert len(listed(api)) == (1 if finished else 0)


def test_making_a_task_inactive_removes_it_from_today(api):
    task = api.post('/api/recurring-tasks', json=body()).json()
    api.put(f"/api/recurring-tasks/{task['task_id']}", json=body(status='Inactive'))
    assert listed(api) == []


def test_api_reports_a_database_error(api):
    with patch('routes.daily_tasks.DailyTaskGenerationService.get_tasks_for_screen', side_effect=RuntimeError('down')):
        response = TestClient(api.app, raise_server_exceptions=False).get(
            '/api/daily-tasks', params={'date': today().date().isoformat()})
    assert response.status_code == 500


@pytest.mark.parametrize('days', [-1, 29])
def test_keep_for_is_limited(api, days):
    assert api.post('/api/recurring-tasks', json=body(frequency='Weekly', due='Monday', keep_days=days)).status_code == 422


# --- Deleting a family member ---

@pytest.fixture
def members(api):
    from routes import family_members
    from services.family_member_service import FamilyMemberService
    with patch.object(family_members, 'family_service', FamilyMemberService()):
        yield [api.post('/api/family-members', json=dict(name=name, member_type='Person', status='Active')).json()['member_id']
               for name in ('Bob', 'Marjorie')]


def test_member_whose_tasks_were_reassigned_can_be_deleted(api, members):
    old, new = members
    task = api.post('/api/recurring-tasks', json=body(assigned_to=old)).json()
    api.put(f"/api/recurring-tasks/{task['task_id']}", json=body(assigned_to=new))
    assert api.delete(f'/api/family-members/{old}').status_code == 204
    # The new owner is protected, or the task would be left with nobody
    assert api.delete(f'/api/family-members/{new}').status_code == 409
