from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional
from uuid import UUID
from datetime import datetime, date, timedelta

from app.core.database import get_db
from app.routers.auth import get_current_user, RoleChecker
from app.models.db_models import User, Payment, Membership, Customer, AuditLog
from app.schemas.schemas import PaymentCreate, PaymentResponse
from app.mcp.tools import record_payment, generate_invoice
from app.utils.pdf_generator import generate_pdf_invoice

router = APIRouter(prefix="/payments", tags=["Payments"])

owner_or_manager = RoleChecker(["OWNER", "MANAGER"])
any_staff = RoleChecker(["OWNER", "MANAGER", "STAFF"])

@router.post("/", response_model=PaymentResponse, status_code=201)
def create_payment(
    payment_in: PaymentCreate,
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    res = record_payment(
        customer_id=str(payment_in.customer_id),
        membership_id=str(payment_in.membership_id),
        amount=payment_in.amount,
        payment_method=payment_in.payment_method,
        transaction_id=payment_in.transaction_id
    )
    if res.get("status") == "error":
        raise HTTPException(status_code=400, detail=res.get("message"))
        
    db_payment = db.query(Payment).filter(Payment.id == UUID(res["payment_id"])).first()
    return db_payment

@router.get("/", response_model=List[PaymentResponse])
def read_payments(
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    return db.query(Payment).order_by(Payment.payment_date.desc()).offset(skip).limit(limit).all()

@router.get("/dashboard/cashflow")
def get_cashflow_stats(
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    """Aggregate financial KPIs."""
    today = date.today()
    today_start = datetime.combine(today, datetime.min.time())
    month_start = datetime.combine(date(today.year, today.month, 1), datetime.min.time())
    year_start = datetime.combine(date(today.year, 1, 1), datetime.min.time())
    
    # 1. Today's Revenue
    today_rev = db.query(func.sum(Payment.amount)).filter(Payment.payment_date >= today_start).scalar() or 0.0
    
    # 2. Monthly Revenue
    month_rev = db.query(func.sum(Payment.amount)).filter(Payment.payment_date >= month_start).scalar() or 0.0
    
    # 3. Annual Revenue
    year_rev = db.query(func.sum(Payment.amount)).filter(Payment.payment_date >= year_start).scalar() or 0.0
    
    # 4. Outstanding Payments
    outstanding = db.query(func.sum(Membership.cost)).filter(
        Membership.payment_status.in_(["PENDING", "OVERDUE"])
    ).scalar() or 0.0
    
    # 5. Last 6 Months Revenue Trend
    trend = []
    for i in range(5, -1, -1):
        target_date = today - timedelta(days=30 * i)
        m_start = datetime.combine(date(target_date.year, target_date.month, 1), datetime.min.time())
        if target_date.month == 12:
            m_end = datetime.combine(date(target_date.year + 1, 1, 1), datetime.min.time())
        else:
            m_end = datetime.combine(date(target_date.year, target_date.month + 1, 1), datetime.min.time())
            
        m_rev = db.query(func.sum(Payment.amount)).filter(Payment.payment_date.between(m_start, m_end)).scalar() or 0.0
        trend.append({
            "month": m_start.strftime("%B %Y"),
            "revenue": float(m_rev)
        })
        
    return {
        "today_revenue": float(today_rev),
        "monthly_revenue": float(month_rev),
        "annual_revenue": float(year_rev),
        "outstanding_payments": float(outstanding),
        "revenue_trend": trend
    }

@router.get("/{payment_id}/invoice")
def download_payment_invoice(
    payment_id: UUID,
    current_user: User = Depends(any_staff)
):
    """Retrieve receipt details and stream PDF invoice file."""
    res = generate_invoice(str(payment_id))
    if res.get("status") == "error":
        raise HTTPException(status_code=404, detail=res.get("message"))
        
    pdf_buffer = generate_pdf_invoice(res)
    
    response = StreamingResponse(pdf_buffer, media_type="application/pdf")
    response.headers["Content-Disposition"] = f"attachment; filename=invoice_{res['invoice_number']}.pdf"
    return response
