import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
import os

from app.main import app
from app.core.database import Base, get_db
from app.core.security import get_password_hash

# Use a local SQLite database for unit tests to avoid modifying PostgreSQL
SQLALCHEMY_DATABASE_URL = "sqlite:///./test.db"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Override the database dependency
def override_get_db():
    try:
        db = TestingSessionLocal()
        yield db
    finally:
        db.close()

app.dependency_overrides[get_db] = override_get_db

client = TestClient(app)

@pytest.fixture(scope="module", autouse=True)
def setup_db():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    # Clean up SQLite test file safely
    try:
        if os.path.exists("./test.db"):
            os.remove("./test.db")
    except Exception:
        pass

def test_user_registration_and_login():
    # 1. Register a test user
    response = client.post(
        "/api/v1/auth/register",
        json={"email": "testowner@example.com", "password": "password123", "full_name": "Test Owner", "role": "OWNER"}
    )
    assert response.status_code == 201
    assert response.json()["email"] == "testowner@example.com"
    assert response.json()["role"] == "OWNER"

    # 2. Login to receive JWT access token
    login_response = client.post(
        "/api/v1/auth/login",
        data={"username": "testowner@example.com", "password": "password123"}
    )
    assert login_response.status_code == 200
    token_data = login_response.json()
    assert "access_token" in token_data
    assert token_data["token_type"] == "bearer"

def test_customer_crud_operations():
    # Login to get token
    login_response = client.post(
        "/api/v1/auth/login",
        data={"username": "testowner@example.com", "password": "password123"}
    )
    token = login_response.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Create customer
    customer_data = {
        "full_name": "John Tester",
        "phone": "+1999999999",
        "email": "johntester@example.com",
        "address": "456 Test Blvd",
        "emergency_contact": "Jane Tester - +1999999998",
        "notes": "Prefers evening slots"
    }
    response = client.post("/api/v1/customers/", json=customer_data, headers=headers)
    assert response.status_code == 201
    cust_id = response.json()["id"]
    assert response.json()["full_name"] == "John Tester"

    # 2. Read customer profile
    profile_response = client.get(f"/api/v1/customers/{cust_id}", headers=headers)
    assert profile_response.status_code == 200
    assert profile_response.json()["customer"]["phone"] == "+1999999999"

    # 3. Create a membership for customer
    membership_data = {
        "customer_id": cust_id,
        "membership_type": "Monthly",
        "start_date": "2026-06-01",
        "end_date": "2026-07-01",
        "cost": 50.0,
        "payment_status": "PENDING"
    }
    mem_response = client.post("/api/v1/memberships/", json=membership_data, headers=headers)
    assert mem_response.status_code == 201
    mem_id = mem_response.json()["id"]

    # 4. Check membership remaining days
    status_response = client.get(f"/api/v1/memberships/status/{cust_id}", headers=headers)
    assert status_response.status_code == 200
    assert status_response.json()["payment_status"] == "PENDING"

    # 5. Check churn prediction (predicts John since he has 0 attendance and pending payment)
    churn_response = client.post(
        "/api/v1/assistant/chat",
        json={"message": f"Predict churn for John Tester"},
        headers=headers
    )
    assert churn_response.status_code == 200
    assert "churn" in churn_response.json()["response"].lower()


def test_fitness_and_nutrition_module():
    # Login to get token
    login_response = client.post(
        "/api/v1/auth/login",
        data={"username": "testowner@example.com", "password": "password123"}
    )
    token = login_response.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Create a customer with health parameters
    customer_data = {
        "full_name": "Fitness Enthusiast",
        "phone": "+1888888888",
        "email": "enthusiast@example.com",
        "age": 30,
        "gender": "Male",
        "height_cm": 180.0,
        "weight_kg": 80.0,
        "activity_level": "MODERATE",
        "goal": "WEIGHT_LOSS",
        "body_fat": 15.0,
        "target_weight": 75.0
    }
    response = client.post("/api/v1/customers/", json=customer_data, headers=headers)
    assert response.status_code == 201
    cust = response.json()
    assert cust["full_name"] == "Fitness Enthusiast"
    # BMI should be calculated: 80 / (1.8^2) = 24.69
    assert cust["bmi"] is not None
    assert round(cust["bmi"], 1) == 24.7

    cust_id = cust["id"]

    # 2. Get AI Nutrition recommendations
    nutrition_response = client.get(f"/api/v1/customers/{cust_id}/nutrition", headers=headers)
    assert nutrition_response.status_code == 200
    nutrition = nutrition_response.json()
    assert "calories" in nutrition
    assert "protein" in nutrition
    assert "carbs" in nutrition
    assert "fats" in nutrition
    assert nutrition["expected_weekly_weight_change"] == -0.5

    # 3. Log a new weight progress
    progress_data = {
        "weight": 78.5,
        "body_fat": 14.2
    }
    progress_response = client.post(f"/api/v1/customers/{cust_id}/progress", json=progress_data, headers=headers)
    assert progress_response.status_code == 201
    progress_entry = progress_response.json()
    assert progress_entry["weight"] == 78.5
    assert progress_entry["body_fat"] == 14.2
    # Check that BMI was re-calculated: 78.5 / (1.8^2) = 24.23
    assert round(progress_entry["bmi"], 1) == 24.2

    # 4. Read progress logs
    list_response = client.get(f"/api/v1/customers/{cust_id}/progress", headers=headers)
    assert list_response.status_code == 200
    progress_list = list_response.json()
    # Should have at least 2 entries (initial from creation + 1 logged manually)
    assert len(progress_list) >= 2

