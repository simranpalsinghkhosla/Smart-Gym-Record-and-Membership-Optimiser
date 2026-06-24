import csv
from io import StringIO
from fastapi import APIRouter, Depends, HTTPException, status, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import List, Optional
from uuid import UUID

from app.core.database import get_db
from app.routers.auth import get_current_user, RoleChecker
from app.models.db_models import User, Customer, AuditLog, FitnessProgress
from app.schemas.schemas import CustomerCreate, CustomerUpdate, CustomerResponse, CustomerProfileResponse, FitnessProgressCreate, FitnessProgressResponse
from app.mcp.tools import add_customer, update_customer, get_customer

router = APIRouter(prefix="/customers", tags=["Customers"])

# Access control definitions
owner_or_manager = RoleChecker(["OWNER", "MANAGER"])
any_staff = RoleChecker(["OWNER", "MANAGER", "STAFF"])

@router.post("/", response_model=CustomerResponse, status_code=201)
def create_new_customer(
    customer_in: CustomerCreate,
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    res = add_customer(
        full_name=customer_in.full_name,
        phone=customer_in.phone,
        email=customer_in.email,
        address=customer_in.address,
        emergency_contact=customer_in.emergency_contact,
        notes=customer_in.notes,
        age=customer_in.age,
        gender=customer_in.gender,
        height_cm=customer_in.height_cm,
        weight_kg=customer_in.weight_kg,
        activity_level=customer_in.activity_level,
        goal=customer_in.goal,
        body_fat=customer_in.body_fat,
        target_weight=customer_in.target_weight
    )
    if res.get("status") == "error":
        raise HTTPException(status_code=400, detail=res.get("message"))
    
    # Get created customer
    db_customer = db.query(Customer).filter(Customer.id == UUID(res["customer"]["id"])).first()
    return db_customer

@router.get("/", response_model=List[CustomerResponse])
def read_customers(
    search: Optional[str] = Query(None, description="Search by name or phone number"),
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    query = db.query(Customer)
    if search:
        query = query.filter(
            (Customer.full_name.ilike(f"%{search}%")) |
            (Customer.phone.ilike(f"%{search}%")) |
            (Customer.email.ilike(f"%{search}%"))
        )
    return query.offset(skip).limit(limit).all()

@router.get("/export", response_model=None)
def export_customers(
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    """GDPR-compliant customer data export as CSV."""
    customers = db.query(Customer).all()
    
    f = StringIO()
    writer = csv.writer(f)
    # Header
    writer.writerow(["Customer ID", "Full Name", "Phone", "Email", "Address", "Emergency Contact", "Notes", "Registration Date"])
    
    for c in customers:
        writer.writerow([
            str(c.id),
            c.full_name,
            c.phone,
            c.email or "",
            c.address or "",
            c.emergency_contact or "",
            c.notes or "",
            c.created_at.isoformat() if c.created_at else ""
        ])
    
    f.seek(0)
    response = StreamingResponse(f, media_type="text/csv")
    response.headers["Content-Disposition"] = "attachment; filename=customers_export.csv"
    
    # Audit log
    audit = AuditLog(user_id=current_user.id, action="EXPORT_CUSTOMER_DATA", details={"count": len(customers)})
    db.add(audit)
    db.commit()
    
    return response

@router.get("/{customer_id}", response_model=CustomerProfileResponse)
def read_customer_profile(
    customer_id: UUID,
    current_user: User = Depends(any_staff)
):
    res = get_customer(str(customer_id))
    if res.get("status") == "error":
        raise HTTPException(status_code=404, detail=res.get("message"))
    return res

@router.put("/{customer_id}", response_model=CustomerResponse)
def update_customer_profile(
    customer_id: UUID,
    customer_in: CustomerUpdate,
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    # Filter out None fields to perform selective updates
    update_data = customer_in.model_dump(exclude_unset=True)
    res = update_customer(str(customer_id), update_data)
    if res.get("status") == "error":
        raise HTTPException(status_code=400, detail=res.get("message"))
        
    db_customer = db.query(Customer).filter(Customer.id == customer_id).first()
    return db_customer

@router.delete("/{customer_id}", status_code=204)
def delete_gym_customer(
    customer_id: UUID,
    current_user: User = Depends(owner_or_manager),
    db: Session = Depends(get_db)
):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
        
    db.delete(customer)
    
    # Create audit log
    audit = AuditLog(user_id=current_user.id, action="DELETE_CUSTOMER", details={"customer_id": str(customer_id), "name": customer.full_name})
    db.add(audit)
    db.commit()
    return None

@router.get("/{customer_id}/nutrition")
def get_customer_nutrition(
    customer_id: UUID,
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
        
    if not all(v is not None for v in [customer.age, customer.gender, customer.height_cm, customer.weight_kg, customer.activity_level, customer.goal]):
        raise HTTPException(
            status_code=400,
            detail="Health metrics (age, gender, height, weight, activity level, and goal) must be fully set to calculate nutrition recommendations."
        )
        
    from app.agents.nutrition_agent import calculate_nutrition_recommendation
    try:
        recommendation = calculate_nutrition_recommendation(
            age=customer.age,
            gender=customer.gender,
            height_cm=customer.height_cm,
            weight_kg=customer.weight_kg,
            activity_level=customer.activity_level,
            goal=customer.goal
        )
        return recommendation
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to calculate nutrition: {str(e)}")

@router.get("/{customer_id}/progress", response_model=List[FitnessProgressResponse])
def get_customer_progress(
    customer_id: UUID,
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
        
    progress = db.query(FitnessProgress).filter(
        FitnessProgress.customer_id == customer_id
    ).order_by(FitnessProgress.created_at.asc()).all()
    return progress

@router.post("/{customer_id}/progress", response_model=FitnessProgressResponse, status_code=201)
def add_customer_progress(
    customer_id: UUID,
    progress_in: FitnessProgressCreate,
    current_user: User = Depends(any_staff),
    db: Session = Depends(get_db)
):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
        
    # Calculate new BMI
    weight = progress_in.weight
    body_fat = progress_in.body_fat
    height = customer.height_cm
    
    bmi = None
    if weight is not None and height is not None and height > 0:
        bmi = round(weight / ((height / 100) ** 2), 2)
        
    # Update customer table
    customer.weight_kg = weight
    if body_fat is not None:
        customer.body_fat = body_fat
    if bmi is not None:
        customer.bmi = bmi
        
    # Create progress log entry
    progress = FitnessProgress(
        customer_id=customer_id,
        weight=weight,
        body_fat=body_fat,
        bmi=bmi
    )
    db.add(progress)
    db.commit()
    db.refresh(progress)
    
    # Audit log
    audit = AuditLog(action="LOG_FITNESS_PROGRESS", details={"customer_id": str(customer_id), "weight": weight, "body_fat": body_fat})
    db.add(audit)
    db.commit()
    
    return progress
