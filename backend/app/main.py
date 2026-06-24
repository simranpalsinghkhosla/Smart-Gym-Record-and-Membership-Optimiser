import asyncio
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from datetime import datetime, date, timedelta
import random

from app.core.config import settings
from app.core.database import engine, Base, SessionLocal
from sqlalchemy import text
from app.core.security import get_password_hash
from app.models.db_models import User, Customer, Membership, Attendance, Payment, FitnessProgress
from app.routers import auth, customers, memberships, payments, attendance, assistant
from app.utils.scheduler import check_expiries_and_notify

# Auto-create tables
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(auth.router, prefix=settings.API_V1_STR)
app.include_router(customers.router, prefix=settings.API_V1_STR)
app.include_router(memberships.router, prefix=settings.API_V1_STR)
app.include_router(payments.router, prefix=settings.API_V1_STR)
app.include_router(attendance.router, prefix=settings.API_V1_STR)
app.include_router(assistant.router, prefix=settings.API_V1_STR)

def seed_database():
    db = SessionLocal()
    # 1. Seed Users if empty
    if db.query(User).count() == 0:
        print("Seeding users...")
        owner = User(
            email="owner@smartgym.ai",
            hashed_password=get_password_hash("owner123"),
            full_name="Alex Mercer (Owner)",
            role="OWNER"
        )
        manager = User(
            email="manager@smartgym.ai",
            hashed_password=get_password_hash("manager123"),
            full_name="Sarah Connor (Manager)",
            role="MANAGER"
        )
        staff = User(
            email="staff@smartgym.ai",
            hashed_password=get_password_hash("staff123"),
            full_name="John Doe (Staff)",
            role="STAFF"
        )
        db.add_all([owner, manager, staff])
        db.commit()

    # 2. Seed Customers, Memberships, Payments, & Attendance if empty
    if db.query(Customer).count() == 0:
        print("Seeding dummy customers and metrics...")
        names = [
            ("Jordan Belfort", "Monthly"), ("Michael Scott", "Quarterly"), ("Pam Beesly", "Annual"),
            ("Jim Halpert", "Monthly"), ("Dwight Schrute", "Annual"), ("Angela Martin", "Monthly"),
            ("Bruce Wayne", "Annual"), ("Clark Kent", "Quarterly"), ("Diana Prince", "Annual"),
            ("Peter Parker", "Monthly")
        ]
        
        today = date.today()
        
        for idx, (name, m_type) in enumerate(names):
            cust = Customer(
                full_name=name,
                phone=f"+1555010{idx:02d}",
                email=f"{name.lower().replace(' ', '.')}@example.com",
                address=f"{100 + idx} Gym Street, Active City",
                emergency_contact=f"Emergency Contact {idx} - +1555099{idx:02d}",
                notes="Loves high-intensity workouts and functional strength training."
            )
            db.add(cust)
            db.flush() # Populate Customer ID
            
            # Setup membership dates
            if idx == 0: # Expired membership
                start_date = today - timedelta(days=40)
                end_date = today - timedelta(days=10)
                pay_status = "OVERDUE"
            elif idx == 1: # Expiring soon
                start_date = today - timedelta(days=25)
                end_date = today + timedelta(days=5)
                pay_status = "PAID"
            else: # Active
                start_date = today - timedelta(days=15)
                end_date = today + timedelta(days=45)
                if m_type == "Quarterly":
                    end_date = today + timedelta(days=75)
                elif m_type == "Annual":
                    end_date = today + timedelta(days=350)
                pay_status = "PAID"
                
            cost = 50.0 if m_type == "Monthly" else 135.0 if m_type == "Quarterly" else 480.0
            
            mem = Membership(
                customer_id=cust.id,
                membership_type=m_type,
                start_date=start_date,
                end_date=end_date,
                cost=cost,
                payment_status=pay_status
            )
            db.add(mem)
            db.flush()
            
            # Seed Payments
            if pay_status == "PAID":
                pay = Payment(
                    customer_id=cust.id,
                    membership_id=mem.id,
                    amount=cost,
                    payment_date=datetime.combine(start_date, datetime.min.time()),
                    payment_method=random.choice(["CASH", "CARD", "UPI", "BANK_TRANSFER"]),
                    transaction_id=f"TXN-{random.randint(100000, 999999)}",
                    status="PAID"
                )
                db.add(pay)
                
            # Seed Attendance (past 30 days)
            # High attendance for active, low for expired/expiring
            days_to_check = 30
            visit_probability = 0.6 if idx > 2 else 0.15
            for day_offset in range(days_to_check):
                att_date = today - timedelta(days=day_offset)
                if random.random() < visit_probability and att_date >= start_date:
                    # Random time between 6 AM and 9 PM
                    att_time = datetime.combine(att_date, datetime.min.time()) + timedelta(
                        hours=random.randint(6, 20), minutes=random.randint(0, 59)
                    )
                    att = Attendance(
                        customer_id=cust.id,
                        timestamp=att_time
                    )
                    db.add(att)
                    
        db.commit()
        print("Database successfully seeded.")
    db.close()

@app.on_event("startup")
async def startup_event():
    # Execute raw sql column migrations to support sqlite (tests) and postgres (prod)
    db = SessionLocal()
    try:
        columns = [
            ("age", "INTEGER"),
            ("gender", "VARCHAR(20)"),
            ("height_cm", "DOUBLE PRECISION"),
            ("weight_kg", "DOUBLE PRECISION"),
            ("activity_level", "VARCHAR(50)"),
            ("goal", "VARCHAR(50)"),
            ("body_fat", "DOUBLE PRECISION"),
            ("target_weight", "DOUBLE PRECISION"),
            ("bmi", "DOUBLE PRECISION")
        ]
        dialect = db.bind.dialect.name
        for col, col_type in columns:
            try:
                # SQLite dialect uses DOUBLE for floats
                sqlite_type = "DOUBLE" if "DOUBLE" in col_type else col_type
                if dialect == "sqlite":
                    db.execute(text(f"ALTER TABLE customers ADD COLUMN {col} {sqlite_type}"))
                else:
                    db.execute(text(f"ALTER TABLE customers ADD COLUMN IF NOT EXISTS {col} {col_type}"))
                db.commit()
            except Exception:
                db.rollback()
    finally:
        db.close()

    seed_database()
    # Run the background scheduler loop as a non-blocking asyncio task
    asyncio.create_task(check_expiries_and_notify())

@app.get("/")
def read_root():
    return {"message": "Welcome to SmartGym AI API. Head to /docs for endpoint details."}
