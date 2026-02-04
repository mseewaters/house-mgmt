#!/usr/bin/env python
"""Diagnostic script to test the complete_daily_task endpoint locally"""
import sys
import os

# Add src to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'src'))

# Set test environment
os.environ['DYNAMODB_TABLE'] = 'house-mgmt-test'
os.environ['STAGE'] = 'dev'
os.environ['LOG_LEVEL'] = 'INFO'

print("=" * 70)
print("DIAGNOSTIC TEST: Testing complete_daily_task endpoint")
print("=" * 70)

# Test 1: Check if middleware imports correctly
print("\n[1] Testing middleware import...")
try:
    from house_mgmt.middleware.correlation import CorrelationIDMiddleware
    print("✓ Middleware imported successfully")
except ImportError as e:
    print(f"✗ Failed to import middleware: {e}")
    sys.exit(1)

# Test 2: Check if routes import correctly
print("\n[2] Testing routes import...")
try:
    from house_mgmt.routes.daily_tasks import router
    print("✓ Daily tasks router imported successfully")
    # List routes
    print(f"  Routes in daily_tasks router:")
    for route in router.routes:
        print(f"    - {route.path} [{route.methods}]")
except ImportError as e:
    print(f"✗ Failed to import routes: {e}")
    sys.exit(1)

# Test 3: Check if FastAPI app initializes
print("\n[3] Testing FastAPI app initialization...")
try:
    from house_mgmt.main import app
    print("✓ FastAPI app initialized successfully")
except Exception as e:
    print(f"✗ Failed to initialize app: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

# Test 4: Check registered routes
print("\n[4] Checking registered routes in FastAPI app...")
route_found = False
for route in app.routes:
    if hasattr(route, 'path') and 'daily-tasks' in route.path and 'complete' in route.path:
        print(f"✓ Found route: {route.path} [{route.methods}]")
        route_found = True

if not route_found:
    print("✗ Complete task route NOT found in app routes")
    print("\nAll routes in app:")
    for route in app.routes:
        if hasattr(route, 'path'):
            methods = getattr(route, 'methods', [])
            print(f"  - {route.path} {methods}")
else:
    print("\n✓ Complete task route is registered")

# Test 5: Try a simple GET request first
print("\n[5] Testing basic health endpoint...")
try:
    from fastapi.testclient import TestClient
    client = TestClient(app)
    
    response = client.get("/api/health")
    print(f"✓ Health check: {response.status_code}")
    
except Exception as e:
    print(f"✗ Failed health check: {e}")
    import traceback
    traceback.print_exc()

# Test 6: Try to call the complete endpoint
print("\n[6] Testing complete endpoint with mock task...")
try:
    from fastapi.testclient import TestClient
    import boto3
    from moto import mock_dynamodb
    
    # Use mock DynamoDB
    with mock_dynamodb():
        dynamodb = boto3.resource('dynamodb', region_name='us-east-1')
        table = dynamodb.create_table(
            TableName='house-mgmt-test',
            KeySchema=[
                {'AttributeName': 'PK', 'KeyType': 'HASH'},
                {'AttributeName': 'SK', 'KeyType': 'RANGE'}
            ],
            AttributeDefinitions=[
                {'AttributeName': 'PK', 'AttributeType': 'S'},
                {'AttributeName': 'SK', 'AttributeType': 'S'}
            ],
            BillingMode='PAY_PER_REQUEST'
        )
        
        # Create a test task
        from house_mgmt.dal.daily_task_dal import DailyTaskDAL
        from house_mgmt.models.daily_task import DailyTaskCreate
        
        daily_dal = DailyTaskDAL(table_name='house-mgmt-test')
        task_data = DailyTaskCreate(
            task_name="Test task",
            assigned_to="member-uuid-123",
            recurring_task_id="recurring-uuid-456",
            date="2024-08-02",
            due_time="Morning",
            status="Pending",
            category="Medication",
            overdue_when="1 hour"
        )
        created_task = daily_dal.create_daily_task(task_data)
        print(f"✓ Created test task: {created_task.task_id}")
        
        # Now test the endpoint
        client = TestClient(app)
        response = client.put(f"/api/daily-tasks/{created_task.task_id}/complete")
        print(f"✓ Complete endpoint response: {response.status_code}")
        if response.status_code == 200:
            print(f"  Task marked complete: {response.json()['status']}")
        else:
            print(f"  Response: {response.text}")
            
except ImportError as e:
    print(f"⚠ Skipping test (moto not installed): {e}")
except Exception as e:
    print(f"✗ Failed to test endpoint: {e}")
    import traceback
    traceback.print_exc()

print("\n" + "=" * 70)
print("Diagnostic test complete")
print("=" * 70)
