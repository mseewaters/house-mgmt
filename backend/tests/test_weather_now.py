"""
Live conditions ("now") and sun times in the weather payload.
The existing "current" block is daily forecast data and must not change: the home screen shows it.
"""
import copy
import json
from unittest.mock import Mock, patch

import boto3
import pytest
from moto import mock_aws

BUCKET = 'house-mgmt-weather-test'

RAW = {
    "daily": [
        {
            "dt": 1754413200,
            "temp": {"day": 83.3, "min": 63.52, "max": 83.44},
            "humidity": 59,
            "wind_speed": 10.33,
            "weather": [{"id": 804, "description": "overcast clouds", "icon": "04d"}],
        }
    ],
    "current": {
        "dt": 1754440000,
        "sunrise": 1754388100,
        "sunset": 1754438900,
        "temp": 71.6,
        "humidity": 82,
        "wind_speed": 3.44,
        "weather": [
            {"id": 500, "description": "light rain", "icon": "10n"},
            {"id": 701, "description": "mist", "icon": "50n"},
        ],
    },
    "fetched_at": "2025-08-06T00:26:40+00:00",
}


def get_weather(raw):
    with mock_aws():
        s3 = boto3.client('s3', region_name='us-east-1')
        s3.create_bucket(Bucket=BUCKET)
        s3.put_object(Bucket=BUCKET, Key='openweather-raw.json', Body=json.dumps(raw))
        from services.weather_service import WeatherService
        return WeatherService(bucket_name=BUCKET).get_current_weather()


def test_now_uses_live_conditions():
    assert get_weather(RAW)["now"] == {
        "temperature": 72,
        "humidity": 82,
        "wind_speed": 3,
        "condition_id": 500,
        "icon": "10n",
    }


def test_sun_times_are_utc_unix_seconds():
    assert get_weather(RAW)["sun"] == {"sunrise": 1754388100, "sunset": 1754438900}


def test_existing_fields_do_not_change_when_live_conditions_are_present():
    without_live = {k: v for k, v in RAW.items() if k != "current"}
    before, after = get_weather(without_live), get_weather(RAW)
    for key in ("current", "today", "forecast", "updated_at"):
        assert after[key] == before[key]
    assert after["current"]["temperature"] == 83


def test_older_cached_data_without_live_conditions_still_works():
    result = get_weather({k: v for k, v in RAW.items() if k != "current"})
    assert result["now"] is None
    assert result["sun"] is None
    assert result["today"]["high"] == 83


@pytest.mark.parametrize("field", ["temp", "humidity", "wind_speed", "weather"])
def test_incomplete_live_conditions_do_not_break_the_rest(field):
    raw = copy.deepcopy(RAW)
    del raw["current"][field]
    result = get_weather(raw)
    assert result["now"] is None
    assert result["sun"] == {"sunrise": 1754388100, "sunset": 1754438900}
    assert result["today"]["high"] == 83


@pytest.mark.parametrize("field", ["sunrise", "sunset"])
def test_missing_sun_time_keeps_live_conditions(field):
    raw = copy.deepcopy(RAW)
    del raw["current"][field]
    result = get_weather(raw)
    assert result["sun"] is None
    assert result["now"]["temperature"] == 72


def test_update_lambda_requests_live_conditions():
    from lambdas.weather_update_handler import fetch_openweather_data

    response = Mock(status_code=200)
    response.json.return_value = copy.deepcopy(RAW)
    with patch('lambdas.weather_update_handler.requests.get', return_value=response) as get:
        saved = fetch_openweather_data('test-key')

    params = get.call_args.kwargs['params']
    assert 'current' not in params['exclude'].split(',')
    assert 'daily' not in params['exclude'].split(',')
    assert params['units'] == 'imperial'
    assert saved['current'] == RAW['current']
