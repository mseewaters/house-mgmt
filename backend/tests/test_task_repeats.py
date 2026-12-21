"""
Repeats every few days, weeks or months, one-time tasks, 'any time' tasks, House tasks,
and adding one task for several people.
"""
from datetime import date, datetime, timedelta
from unittest.mock import patch

import pytest

from tests.kitchen import BOB, SADIE, api, body, kitchen, listed, members, today  # noqa: F401 (fixtures)
from models.recurring_task import RecurringTaskCreate
from utils.schedule import KITCHEN_TZ, latest_due_date


def local(moment):
    return moment.astimezone(KITCHEN_TZ).strftime('%Y-%m-%d %H:%M')


# --- Schedules ---

@pytest.mark.parametrize('every,unit,start,on,expected', [
    (6, 'week', '2026-12-05', '2026-12-05', '2026-12-05'),
    (6, 'week', '2026-12-05', '2027-01-15', '2026-12-05'),
    (6, 'week', '2026-12-05', '2027-01-16', '2027-01-16'),
    (3, 'day', '2026-12-30', '2027-01-03', '2027-01-02'),
    (3, 'day', '2026-03-07', '2026-03-10', '2026-03-10'),  # across the clock change
    (3, 'month', '2026-01-31', '2026-04-29', '2026-01-31'),
    (3, 'month', '2026-01-31', '2026-04-30', '2026-04-30'),
    (3, 'month', '2026-01-31', '2026-07-30', '2026-04-30'),
    (3, 'month', '2026-01-31', '2026-07-31', '2026-07-31'),
    (2, 'month', '2026-12-31', '2027-02-28', '2027-02-28'),
    (2, 'month', '2026-12-31', '2027-04-30', '2027-04-30'),
])
def test_every_n(every, unit, start, on, expected):
    due = latest_due_date('Every', start, date.fromisoformat(on), every=every, unit=unit, start=date.fromisoformat(start))
    assert due.isoformat() == expected


@pytest.mark.parametrize('on,expected', [
    ('2027-01-31', '2027-01-31'), ('2027-02-27', '2027-01-31'), ('2027-02-28', '2027-02-28'),
    ('2027-03-01', '2027-02-28'), ('2027-03-31', '2027-03-31'), ('2028-02-29', '2028-02-29'),
])
def test_monthly_on_the_31st_uses_the_last_day_of_shorter_months(on, expected):
    assert latest_due_date('Monthly', '31st', date.fromisoformat(on)).isoformat() == expected


def test_bath_every_6_weeks_carries_over_for_a_week_then_returns_on_schedule(kitchen):
    kitchen.define('Bath', 'Every', every=6, unit='week', start_date='2026-12-18', due=None)
    kitchen.at('2026-12-17 12:00').hourly_job()
    assert kitchen.screen() == []
    kitchen.at('2026-12-18 01:00').hourly_job()
    assert kitchen.only().days_late == 0
    kitchen.at('2026-12-21 09:00').hourly_job()
    assert kitchen.only().days_late == 3
    kitchen.at('2026-12-26 00:00').hourly_job()
    assert kitchen.screen() == []
    kitchen.at('2027-01-29 01:00').hourly_job()
    assert (kitchen.only().date, kitchen.only().days_late) == ('2027-01-29', 0)


def test_doing_a_bath_late_does_not_move_the_next_one(kitchen):
    kitchen.define('Bath', 'Every', every=6, unit='week', start_date='2026-12-18', due=None)
    kitchen.at('2026-12-18 01:00').hourly_job()
    kitchen.at('2026-12-21 10:00').finish(kitchen.only())
    kitchen.at('2026-12-22 10:00').hourly_job()
    assert kitchen.screen() == []
    kitchen.at('2027-01-29 01:00').hourly_job()
    assert kitchen.only().date == '2027-01-29'


def test_nothing_appears_before_its_start_date(kitchen):
    kitchen.define('Vacuum', 'Weekly', 'Monday', start_date='2027-01-04')
    kitchen.define('Drops', 'Daily', 'Morning', start_date='2027-01-04')
    kitchen.at('2026-12-28 09:00').hourly_job()
    assert kitchen.screen() == []
    kitchen.at('2027-01-04 09:00').hourly_job()
    assert kitchen.names() == ['Drops', 'Vacuum']


# --- Any time ---

def test_any_time_chore_is_late_from_the_next_day(kitchen):
    kitchen.define('Vacuum', 'Weekly', 'Saturday', time_of_day='Anytime')
    task = kitchen.at('2026-12-19 01:00').hourly_job() or kitchen.only()
    assert (task.due_time, local(task.overdue_at)) == ('Anytime', '2026-12-20 00:00')


def test_a_chore_saved_without_a_time_is_any_time(kitchen):
    kitchen.define('Litter box', 'Weekly', 'Saturday')
    assert (kitchen.at('2026-12-19 01:00').hourly_job() or kitchen.only()).due_time == 'Anytime'


def test_any_time_daily_task_is_never_late_and_never_doubles_up(kitchen):
    kitchen.define('Vitamins', 'Daily', 'Anytime')
    task = kitchen.at('2026-12-20 23:59').hourly_job() or kitchen.only()
    assert task.overdue_at > kitchen.now
    kitchen.at('2026-12-21 00:00').hourly_job()
    assert kitchen.only().date == '2026-12-21'
    assert [t.status for t in kitchen.dal.get_daily_tasks_by_date('2026-12-20')] == ['Cleared']


def test_chore_can_have_a_time_of_day(kitchen):
    kitchen.define('Bins', 'Weekly', 'Saturday', time_of_day='Evening')
    task = kitchen.at('2026-12-19 01:00').hourly_job() or kitchen.only()
    assert (task.due_time, local(task.overdue_at)) == ('Evening', '2026-12-19 23:00')


def test_for_daily_tasks_due_is_the_time_of_day(kitchen):
    kitchen.define('Pills', 'Daily', 'Evening', time_of_day='Morning')
    assert (kitchen.at('2026-12-19 01:00').hourly_job() or kitchen.only()).due_time == 'Evening'


# --- Once ---

def once(kitchen, **extra):
    return kitchen.define('Buy light bulbs', 'Once', **{**dict(due=None, created='2026-12-01'), **extra})


def test_one_time_task_stays_until_done_and_is_never_late_without_a_date(kitchen):
    once(kitchen)
    kitchen.at('2026-12-01 12:00').hourly_job()
    kitchen.at('2027-06-01 12:00').hourly_job()
    task = kitchen.only()
    assert (task.date, task.days_late, task.status) == ('2026-12-01', 0, 'Pending')
    assert task.overdue_at > kitchen.now


def test_one_time_task_with_a_date_becomes_late_but_still_stays(kitchen):
    once(kitchen, start_date='2026-12-20')
    kitchen.at('2026-12-19 12:00').hourly_job()
    assert kitchen.screen() == []
    kitchen.at('2026-12-20 12:00').hourly_job()
    assert kitchen.only().days_late == 0
    kitchen.at('2027-02-20 12:00').hourly_job()
    assert kitchen.only().days_late == 62


def test_one_time_task_with_a_time_of_day_is_for_today():
    task = RecurringTaskCreate(**body(frequency='Once', due=None, time_of_day='Evening'))
    assert task.start_date == today().date()


def test_finished_one_time_task_shows_as_done_that_day_then_is_removed_from_the_list(kitchen):
    task = once(kitchen)
    kitchen.at('2026-12-01 12:00').hourly_job()
    kitchen.at('2026-12-21 10:00').finish(kitchen.only())
    kitchen.hourly_job()
    assert kitchen.only().status == 'Completed'
    assert kitchen.recurring.get_recurring_task_by_id(task.task_id)

    kitchen.at('2026-12-22 00:00').hourly_job()
    kitchen.hourly_job()
    assert kitchen.screen() == []
    assert kitchen.recurring.get_recurring_task_by_id(task.task_id) is None
    assert [t.status for t in kitchen.dal.get_daily_tasks_by_date('2026-12-01')] == ['Completed']


def test_undoing_a_one_time_task_brings_it_back_once(kitchen):
    once(kitchen)
    kitchen.at('2026-12-01 12:00').hourly_job()
    task = kitchen.at('2026-12-21 10:00').only()
    kitchen.finish(task)
    kitchen.dal.uncomplete_daily_task(task.task_id)
    kitchen.at('2026-12-22 10:00').hourly_job()
    assert (kitchen.only().task_id, kitchen.only().status) == (task.task_id, 'Pending')


def test_one_time_task_can_be_edited_as_the_api_returned_it(api):
    task = api.post('/api/recurring-tasks', json=body(frequency='Once', due=None)).json()
    changed = api.put(f"/api/recurring-tasks/{task['task_id']}", json={**task, 'task_name': 'Mop'})
    assert changed.status_code == 200
    assert [t['task_name'] for t in listed(api)] == ['Mop']


def test_repeat_can_be_changed_to_weekly_as_the_api_returned_it(api):
    task = api.post('/api/recurring-tasks', json=body(frequency='Every', due=None, every=6, unit='week')).json()
    changed = api.put(f"/api/recurring-tasks/{task['task_id']}",
                      json={**task, 'frequency': 'Weekly', 'due': today().strftime('%A')}).json()
    assert (changed['frequency'], changed['every'], changed['unit']) == ('Weekly', None, None)
    assert len(listed(api)) == 1


def test_editing_how_often_it_repeats_is_saved(api, kitchen):
    task = api.post('/api/recurring-tasks', json=body(frequency='Every', due=None, every=6, unit='week')).json()
    start = (today() + timedelta(days=3)).date().isoformat()
    api.put(f"/api/recurring-tasks/{task['task_id']}",
            json={**task, 'every': 2, 'unit': 'month', 'start_date': start, 'time_of_day': 'Evening'})
    saved = api.get(f"/api/recurring-tasks/{task['task_id']}").json()
    assert (saved['every'], saved['unit'], saved['start_date'], saved['time_of_day']) == (2, 'month', start, 'Evening')
    assert listed(api) == []  # no longer due today


@pytest.mark.parametrize('extra', [
    dict(frequency='Every'),                          # how often?
    dict(frequency='Every', every=1, unit='week'),    # that is Weekly
    dict(frequency='Every', every=53, unit='week'),
    dict(frequency='Every', every=2, unit='year'),
    dict(frequency='Weekly', due=None),
    dict(frequency='Daily', due=None),
    dict(time_of_day='Midnight'),
])
def test_incomplete_repeats_are_refused(api, extra):
    assert api.post('/api/recurring-tasks', json=body(**extra)).status_code == 422


# --- Adding tasks from the new form ---

def form(assignees, **extra):
    return {**dict(title='Bath', assignees=assignees, period='anytime', repeat=dict(unit='once', every=0)), **extra}


def test_one_form_makes_a_separate_task_for_each_person(api, members):
    response = api.post('/api/tasks', json=form(members, repeat=dict(unit='week', every=6)))
    assert response.status_code == 201
    created = response.json()
    assert [t['assigned_to'] for t in created] == members
    assert {(t['frequency'], t['every'], t['unit'], t['keep_days']) for t in created} == {('Every', 6, 'week', 7)}

    first, second = listed(api)
    api.put(f"/api/daily-tasks/{first['task_id']}/complete")
    assert sorted(t['status'] for t in listed(api)) == ['Completed', 'Pending']


def test_house_owns_tasks_without_being_a_family_member(api):
    assert api.post('/api/tasks', json=form(['house'])).status_code == 201
    [task] = listed(api)
    assert (task['assigned_to'], task['due_time'], task['days_late']) == ('house', 'Anytime', 0)


@pytest.mark.parametrize('repeat,period,expected', [
    (('once', 0), 'anytime', dict(frequency='Once', time_of_day='Anytime')),
    (('day', 1), 'evening', dict(frequency='Daily', due='Evening')),
    (('day', 3), 'morning', dict(frequency='Every', every=3, unit='day', time_of_day='Morning')),
    (('week', 1), 'anytime', dict(frequency='Weekly', due='Sunday')),
    (('month', 1), 'anytime', dict(frequency='Monthly', due='31st')),
    (('month', 2), 'afternoon', dict(frequency='Every', every=2, unit='month', time_of_day='Afternoon')),
])
def test_form_repeats(api, repeat, period, expected):
    response = api.post('/api/tasks', json=form(['house'], period=period, start_date='2027-01-31',
                                                repeat=dict(unit=repeat[0], every=repeat[1])))
    assert response.status_code == 201
    [task] = response.json()
    assert {key: task[key] for key in expected} == expected
    assert task['start_date'] == '2027-01-31'
    assert listed(api) == []


def test_form_start_date_defaults_to_today(api):
    api.post('/api/tasks', json=form(['house'], repeat=dict(unit='month', every=1)))
    assert len(listed(api)) == 1


@pytest.mark.parametrize('change', [
    dict(assignees=[]), dict(assignees=['house', BOB]), dict(assignees=['nobody-by-that-id']),
    dict(title='  '), dict(title='x' * 61), dict(period='midnight'),
    dict(repeat=dict(unit='week', every=0)), dict(repeat=dict(unit='week', every=53)), dict(repeat=dict(unit='year', every=1)),
])
def test_bad_form_is_refused_and_saves_nothing(api, kitchen, change):
    assert api.post('/api/tasks', json={**form(['house']), **change}).status_code == 422
    assert kitchen.recurring.get_all_recurring_tasks() == []


def test_same_person_twice_makes_one_task(api, members):
    assert len(api.post('/api/tasks', json=form([members[0]] * 2)).json()) == 1


def test_long_titles_from_the_form_fit(api):
    assert api.post('/api/tasks', json=form(['house'], title='x' * 60)).status_code == 201
    assert listed(api)[0]['task_name'] == 'x' * 60


def test_saving_for_several_people_is_all_or_nothing(api, kitchen, members):
    from dal.recurring_task_dal import RecurringTaskDAL
    from fastapi.testclient import TestClient
    real, calls = RecurringTaskDAL._new_item, []

    def second_clashes(self, data, now):
        item = real(self, data, now)
        calls.append(item)
        return {**item, 'PK': None} if len(calls) == 2 else item

    with patch.object(RecurringTaskDAL, '_new_item', second_clashes):
        response = TestClient(api.app, raise_server_exceptions=False).post('/api/tasks', json=form(members))
    assert response.status_code == 500
    assert len(calls) == 2
    assert kitchen.recurring.get_all_recurring_tasks() == []


def test_two_tablets_completing_the_same_task_is_one_completion(api):
    api.post('/api/tasks', json=form(['house']))
    [task] = listed(api)
    for _ in range(2):
        assert api.put(f"/api/daily-tasks/{task['task_id']}/complete").status_code == 200
    assert [t['status'] for t in listed(api)] == ['Completed']


# --- Editing with the same form ---

def edit(api, task, assignees=None, **extra):
    return api.put(f"/api/tasks/{task['task_id']}", json=form(assignees or ['house'], status='Active', **extra))


def test_house_task_can_be_edited(api):
    [task] = api.post('/api/tasks', json=form(['house'])).json()
    changed = edit(api, task, title='Wash dogs', period='evening', category='Cleaning')
    assert changed.status_code == 200
    assert (changed.json()['task_id'], changed.json()['category']) == (task['task_id'], 'Cleaning')
    [shown] = listed(api)
    assert (shown['task_name'], shown['due_time'], shown['assigned_to']) == ('Wash dogs', 'Evening', 'house')


def test_task_can_be_moved_to_someone_else_and_paused(api, members):
    [task] = api.post('/api/tasks', json=form(['house'])).json()
    edit(api, task, [members[0]])
    assert [t['assigned_to'] for t in listed(api)] == [members[0]]
    api.put(f"/api/tasks/{task['task_id']}", json=form([members[0]], status='Inactive'))
    assert listed(api) == []


def test_editing_a_late_chore_from_its_last_due_date_keeps_it_on_the_screen(api, kitchen):
    late = today() - timedelta(days=2)
    chore = kitchen.define('Litter', 'Weekly', late.strftime('%A'), assigned_to='house')
    kitchen.service.create_missing_tasks(late)
    edit(api, {'task_id': chore.task_id}, title='Litter box', repeat=dict(unit='week', every=1),
         start_date=late.date().isoformat(), keep_days=5)
    [shown] = listed(api)
    assert (shown['task_name'], shown['days_late'], shown['keep_days']) == ('Litter box', 2, 5)


@pytest.mark.parametrize('change,status', [
    (dict(assignees=['house', 'x' * 36]), 422), (dict(assignees=['nobody-by-that-id']), 422),
    (dict(status='Paused'), 422), (dict(title=''), 422),
])
def test_bad_edit_changes_nothing(api, change, status):
    [task] = api.post('/api/tasks', json=form(['house'])).json()
    assert api.put(f"/api/tasks/{task['task_id']}", json={**form(['house'], status='Active'), **change}).status_code == status
    assert api.get(f"/api/recurring-tasks/{task['task_id']}").json() == task


def test_only_one_person_can_be_chosen_when_editing(api, members):
    [task] = api.post('/api/tasks', json=form(['house'])).json()
    assert edit(api, task, members).status_code == 422


def test_editing_a_deleted_task_is_not_found(api):
    assert edit(api, {'task_id': 'gone-already'}).status_code == 404
