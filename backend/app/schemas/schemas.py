from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List
from datetime import datetime, date
from uuid import UUID

# User & Auth Schemas
class UserBase(BaseModel):
    email: EmailStr
    full_name: str
    role: str = "STAFF"

class UserCreate(UserBase):
    password: str

class UserResponse(UserBase):
    id: UUID
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str

class TokenData(BaseModel):
    user_id: Optional[str] = None


# Customer Schemas
class CustomerBase(BaseModel):
    full_name: str
    phone: str
    email: Optional[EmailStr] = None
    address: Optional[str] = None
    emergency_contact: Optional[str] = None
    notes: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    height_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    activity_level: Optional[str] = None
    goal: Optional[str] = None
    body_fat: Optional[float] = None
    target_weight: Optional[float] = None
    bmi: Optional[float] = None

class CustomerCreate(CustomerBase):
    pass

class CustomerUpdate(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    address: Optional[str] = None
    emergency_contact: Optional[str] = None
    notes: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    height_cm: Optional[float] = None
    weight_kg: Optional[float] = None
    activity_level: Optional[str] = None
    goal: Optional[str] = None
    body_fat: Optional[float] = None
    target_weight: Optional[float] = None
    bmi: Optional[float] = None

class CustomerResponse(CustomerBase):
    id: UUID
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

# Fitness Progress Schemas
class FitnessProgressBase(BaseModel):
    weight: float
    body_fat: Optional[float] = None

class FitnessProgressCreate(FitnessProgressBase):
    pass

class FitnessProgressResponse(FitnessProgressBase):
    id: UUID
    customer_id: UUID
    bmi: Optional[float] = None
    created_at: datetime

    class Config:
        from_attributes = True


# Membership Schemas
class MembershipBase(BaseModel):
    membership_type: str  # Monthly, Quarterly, Annual, etc.
    start_date: date
    end_date: date
    cost: float
    payment_status: str = "PENDING"

class MembershipCreate(MembershipBase):
    customer_id: UUID

class MembershipUpdate(BaseModel):
    membership_type: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    cost: Optional[float] = None
    payment_status: Optional[str] = None

class MembershipResponse(MembershipBase):
    id: UUID
    customer_id: UUID
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Attendance Schemas
class AttendanceBase(BaseModel):
    customer_id: UUID

class AttendanceCreate(AttendanceBase):
    pass

class AttendanceResponse(AttendanceBase):
    id: UUID
    timestamp: datetime

    class Config:
        from_attributes = True


# Payment Schemas
class PaymentBase(BaseModel):
    customer_id: UUID
    membership_id: UUID
    amount: float
    payment_method: str  # CASH, CARD, UPI, BANK_TRANSFER
    transaction_id: Optional[str] = None
    status: str = "PAID"

class PaymentCreate(PaymentBase):
    pass

class PaymentResponse(PaymentBase):
    id: UUID
    payment_date: datetime
    created_at: datetime

    class Config:
        from_attributes = True


# Assistant / Chat API Schemas
class AssistantQuery(BaseModel):
    message: str

class AssistantResponse(BaseModel):
    response: str
    agent_logs: Optional[List[str]] = []


# Customer Complete Profile Response (Includes current membership & attendance counts)
class CustomerProfileResponse(BaseModel):
    customer: CustomerResponse
    active_membership: Optional[MembershipResponse] = None
    memberships: List[MembershipResponse] = []
    attendance_count_30_days: int = 0
    payments: List[PaymentResponse] = []
    churn_risk: Optional[float] = None
    fitness_progress: List[FitnessProgressResponse] = []
    nutrition_recommendation: Optional[dict] = None

    class Config:
        from_attributes = True
