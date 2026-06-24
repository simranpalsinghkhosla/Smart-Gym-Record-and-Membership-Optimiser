from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional
from uuid import UUID
from datetime import datetime, date, timedelta

from app.core.database import get_db
from app.routers.auth import get_current_user, RoleChecker
from app.models.db_models import User, Attendance, Customer
from app.schemas.schemas import AttendanceCreate, AttendanceResponse
from app.mcp.tools import mark_attendance, attendance_report

router = APIRouter(prefix="/attendance", tags=["Attendance"])

any_staff = RoleChecker(["OWNER", "MANAGER", "STAFF"])

@router.post("/", response_model=AttendanceResponse, status_code=201)
def check_in_member(
    attendance_in: AttendanceCreate,
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    res = mark_attendance(str(attendance_in.customer_id))
    if res.get("status") == "error":
        raise HTTPException(status_code=400, detail=res.get("message"))
        
    # Get the latest attendance row
    db_attendance = db.query(Attendance).filter(
        Attendance.customer_id == attendance_in.customer_id
    ).order_by(Attendance.timestamp.desc()).first()
    return db_attendance

@router.get("/", response_model=List[AttendanceResponse])
def get_attendance_logs(
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    return db.query(Attendance).order_by(Attendance.timestamp.desc()).offset(skip).limit(limit).all()

@router.get("/report")
def get_footfall_report(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    current_user: User = Depends(any_staff)
):
    res = attendance_report(start_date, end_date)
    if res.get("status") == "error":
        raise HTTPException(status_code=400, detail=res.get("message"))
    return res

@router.get("/analytics")
def get_attendance_analytics(
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    """Deep analytics on busiest weekdays, and active vs inactive members."""
    today = date.today()
    thirty_days_ago = today - timedelta(days=30)
    
    # 1. Busiest days of the week in the last 30 days
    # Using Postgres extract dow (day of week: 0 is Sunday, 6 is Saturday)
    dow_records = db.query(
        func.extract('dow', Attendance.timestamp).label('dow'),
        func.count(Attendance.id).label('count')
    ).filter(
        Attendance.timestamp >= datetime.combine(thirty_days_ago, datetime.min.time())
    ).group_by('dow').all()
    
    weekday_names = {0: "Sunday", 1: "Monday", 2: "Tuesday", 3: "Wednesday", 4: "Thursday", 5: "Friday", 6: "Saturday"}
    dow_counts = {i: 0 for i in range(7)}
    for r in dow_records:
        dow_counts[int(r.dow)] = r.count
        
    weekday_analytics = [
        {"day": weekday_names[i], "count": dow_counts[i]} for i in range(7)
    ]
    
    # 2. Most active members in the last 30 days
    active_m = db.query(
        Customer.full_name,
        func.count(Attendance.id).label('count')
    ).join(Attendance).filter(
        Attendance.timestamp >= datetime.combine(thirty_days_ago, datetime.min.time())
    ).group_by(Customer.id).order_by(func.count(Attendance.id).desc()).limit(5).all()
    
    most_active = [{"name": name, "count": count} for name, count in active_m]
    
    # 3. Inactive members (0 check-ins in last 30 days)
    # We find customers who have memberships but no attendance in 30 days
    all_members_with_membership = db.query(
    Customer.id,
    Customer.full_name
).all()

    active_ids_30_days = {r[0] for r in db.query(Attendance.customer_id).filter(
        Attendance.timestamp >= datetime.combine(thirty_days_ago, datetime.min.time())
    ).distinct().all()}
    
    inactive_members = []
    for c_id, c_name in all_members_with_membership:
        if c_id not in active_ids_30_days:
            inactive_members.append({"id": str(c_id), "name": c_name})
            if len(inactive_members) >= 5:
                break
                
    return {
        "weekday_analytics": weekday_analytics,
        "most_active": most_active,
        "least_active": inactive_members
    }
