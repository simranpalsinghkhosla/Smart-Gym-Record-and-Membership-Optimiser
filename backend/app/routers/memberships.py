from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from uuid import UUID
from datetime import date, timedelta

from app.core.database import get_db
from app.routers.auth import get_current_user, RoleChecker
from app.models.db_models import User, Membership, Customer, AuditLog
from app.schemas.schemas import MembershipCreate, MembershipUpdate, MembershipResponse
from app.mcp.tools import membership_status, renewal_recommendation

router = APIRouter(prefix="/memberships", tags=["Memberships"])

owner_or_manager = RoleChecker(["OWNER", "MANAGER"])
any_staff = RoleChecker(["OWNER", "MANAGER", "STAFF"])

@router.post("/", response_model=MembershipResponse, status_code=201)
def create_membership(
    membership_in: MembershipCreate,
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    customer = db.query(Customer).filter(Customer.id == membership_in.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
        
    db_membership = Membership(
        customer_id=membership_in.customer_id,
        membership_type=membership_in.membership_type,
        start_date=membership_in.start_date,
        end_date=membership_in.end_date,
        cost=membership_in.cost,
        payment_status=membership_in.payment_status
    )
    db.add(db_membership)
    db.commit()
    db.refresh(db_membership)
    
    # Audit log
    audit = AuditLog(
        user_id=current_user.id,
        action="CREATE_MEMBERSHIP",
        details={
            "membership_id": str(db_membership.id),
            "customer_id": str(db_membership.customer_id),
            "type": db_membership.membership_type
        }
    )
    db.add(audit)
    db.commit()
    
    return db_membership

@router.get("/status/{customer_id}")
def check_customer_membership_status(
    customer_id: UUID,
    current_user: User = Depends(any_staff)
):
    res = membership_status(str(customer_id))
    return res

@router.get("/recommend/{customer_id}")
def check_renewal_recommendation(
    customer_id: UUID,
    current_user: User = Depends(any_staff)
):
    res = renewal_recommendation(str(customer_id))
    if res.get("status") == "error":
        raise HTTPException(status_code=400, detail=res.get("message"))
    return res

@router.put("/{membership_id}", response_model=MembershipResponse)
def update_membership(
    membership_id: UUID,
    membership_in: MembershipUpdate,
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    membership = db.query(Membership).filter(Membership.id == membership_id).first()
    if not membership:
        raise HTTPException(status_code=404, detail="Membership not found")
        
    update_data = membership_in.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(membership, key, value)
        
    db.commit()
    db.refresh(membership)
    return membership
