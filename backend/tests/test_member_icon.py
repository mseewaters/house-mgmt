"""Which picture a person has on the Activities screen. Pets use their pet type instead."""
import pytest

from tests.kitchen import api, kitchen, members  # noqa: F401 (fixtures)

BOB = dict(name='Bob', member_type='Person', status='Active')


def test_people_have_a_picture_that_can_be_changed(api, members):
    created = api.post('/api/family-members', json={**BOB, 'person_icon': 'man'})
    assert (created.status_code, created.json()['person_icon']) == (201, 'man')
    path = f"/api/family-members/{created.json()['member_id']}"
    assert api.put(path, json={**created.json(), 'person_icon': 'woman'}).json()['person_icon'] == 'woman'
    assert api.get(path).json()['person_icon'] == 'woman'


def test_members_saved_before_this_setting_have_none(api, members):
    assert [m['person_icon'] for m in api.get('/api/family-members').json()] == [None, None]


def test_changing_a_person_to_a_pet_removes_the_picture(api, members):
    member = api.post('/api/family-members', json={**BOB, 'person_icon': 'man'}).json()
    changed = api.put(f"/api/family-members/{member['member_id']}",
                      json=dict(name='Rex', member_type='Pet', pet_type='dog', status='Active')).json()
    assert (changed['person_icon'], changed['pet_type']) == (None, 'dog')


@pytest.mark.parametrize('extra', [
    dict(person_icon='robot'),
    dict(member_type='Pet', pet_type='dog', person_icon='man'),
])
def test_bad_pictures_are_refused(api, members, extra):
    assert api.post('/api/family-members', json={**BOB, **extra}).status_code == 422
