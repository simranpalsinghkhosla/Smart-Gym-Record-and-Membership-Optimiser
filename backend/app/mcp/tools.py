import json
from datetime import datetime, date, timedelta
from uuid import UUID
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.core.database import SessionLocal
from app.models.db_models import Customer, Membership, Attendance, Payment, User, AuditLog, FitnessProgress

# Helper context manager to handle DB session inside tools
class ToolDBSession:
    def __enter__(self):
        self.db = SessionLocal()
        return self.db
    def __exit__(self, exc_type, exc_val, exc_tb):
        if exc_type:
            self.db.rollback()
        else:
            self.db.commit()
        self.db.close()

# 1. Customer CRUD Tools
def add_customer(full_name: str, phone: str, email: str = None, address: str = None, emergency_contact: str = None, notes: str = None,
                 age: int = None, gender: str = None, height_cm: float = None, weight_kg: float = None, 
                 activity_level: str = None, goal: str = None, body_fat: float = None, target_weight: float = None):
    """Add a new customer to the database."""
    with ToolDBSession() as db:
        # Check if customer with phone already exists
        existing = db.query(Customer).filter(Customer.phone == phone).first()
        if existing:
            return {"status": "error", "message": f"Customer with phone {phone} already exists."}
        
        bmi = None
        if weight_kg is not None and height_cm is not None and height_cm > 0:
            bmi = round(weight_kg / ((height_cm / 100) ** 2), 2)
            
        customer = Customer(
            full_name=full_name,
            phone=phone,
            email=email,
            address=address,
            emergency_contact=emergency_contact,
            notes=notes,
            age=age,
            gender=gender,
            height_cm=height_cm,
            weight_kg=weight_kg,
            activity_level=activity_level,
            goal=goal,
            body_fat=body_fat,
            target_weight=target_weight,
            bmi=bmi
        )
        db.add(customer)
        db.flush() # Populate ID
        
        # Save initial progress if weight or body fat is set
        if weight_kg is not None or body_fat is not None:
            progress = FitnessProgress(
                customer_id=customer.id,
                weight=weight_kg if weight_kg is not None else 0.0,
                body_fat=body_fat,
                bmi=bmi
            )
            db.add(progress)
        
        # Create an audit log
        audit = AuditLog(action="CREATE_CUSTOMER", details={"customer_id": str(customer.id), "full_name": full_name})
        db.add(audit)
        
        return {
            "status": "success",
            "message": f"Customer {full_name} created successfully.",
            "customer": {
                "id": str(customer.id),
                "full_name": customer.full_name,
                "phone": customer.phone,
                "email": customer.email,
                "created_at": customer.created_at.isoformat() if customer.created_at else None
            }
        }

def update_customer(customer_id: str, fields_to_update: dict):
    """Update an existing customer's details."""
    with ToolDBSession() as db:
        customer = db.query(Customer).filter(Customer.id == UUID(customer_id)).first()
        if not customer:
            return {"status": "error", "message": f"Customer with ID {customer_id} not found."}
        
        # Check if weight, body_fat, or height are updated
        new_weight = fields_to_update.get("weight_kg")
        new_body_fat = fields_to_update.get("body_fat")
        new_height = fields_to_update.get("height_cm")
        
        # We need current values if not provided
        weight_val = new_weight if new_weight is not None else customer.weight_kg
        height_val = new_height if new_height is not None else customer.height_cm
        body_fat_val = new_body_fat if new_body_fat is not None else customer.body_fat
        
        new_bmi = customer.bmi
        if weight_val is not None and height_val is not None and height_val > 0:
            new_bmi = round(weight_val / ((height_val / 100) ** 2), 2)
            fields_to_update["bmi"] = new_bmi
        
        for key, value in fields_to_update.items():
            if hasattr(customer, key):
                setattr(customer, key, value)
        
        # Add new progress entry if weight or body fat are updated
        if new_weight is not None or new_body_fat is not None:
            progress = FitnessProgress(
                customer_id=customer.id,
                weight=weight_val if weight_val is not None else 0.0,
                body_fat=body_fat_val,
                bmi=new_bmi
            )
            db.add(progress)
        
        # Create an audit log
        audit = AuditLog(action="UPDATE_CUSTOMER", details={"customer_id": customer_id, "updated_fields": list(fields_to_update.keys())})
        db.add(audit)
        
        return {
            "status": "success",
            "message": f"Customer {customer.full_name} updated successfully.",
            "customer_id": customer_id
        }

def get_customer(customer_id_or_name: str):
    """Retrieve customer profile and active membership status."""
    with ToolDBSession() as db:
        customer = None
        # Try UUID first
        try:
            cust_uuid = UUID(customer_id_or_name)
            customer = db.query(Customer).filter(Customer.id == cust_uuid).first()
        except ValueError:
            pass
        
        if not customer:
            # Try name match or phone
            customer = db.query(Customer).filter(
                (Customer.full_name.ilike(f"%{customer_id_or_name}%")) | 
                (Customer.phone == customer_id_or_name)
            ).first()
            
        if not customer:
            return {"status": "error", "message": f"Customer '{customer_id_or_name}' not found."}
        
        # Fetch memberships
        memberships = db.query(Membership).filter(Membership.customer_id == customer.id).order_by(Membership.end_date.desc()).all()
        membership_list = []
        active_mem = None
        
        today = date.today()
        for mem in memberships:
            mem_data = {
                "id": str(mem.id),
                "type": mem.membership_type,
                "start_date": mem.start_date.isoformat(),
                "end_date": mem.end_date.isoformat(),
                "cost": float(mem.cost),
                "payment_status": mem.payment_status,
                "remaining_days": (mem.end_date - today).days
            }
            membership_list.append(mem_data)
            if mem.start_date <= today <= mem.end_date:
                active_mem = mem_data
                
        # Get latest attendance count in 30 days
        thirty_days_ago = datetime.now() - timedelta(days=30)
        attendance_count = db.query(Attendance).filter(
            Attendance.customer_id == customer.id,
            Attendance.timestamp >= thirty_days_ago
        ).count()
        
        # Get latest payments
        payments = db.query(Payment).filter(Payment.customer_id == customer.id).order_by(Payment.payment_date.desc()).all()
        payment_list = [{
            "id": str(p.id),
            "amount": float(p.amount),
            "date": p.payment_date.isoformat(),
            "method": p.payment_method,
            "status": p.status
        } for p in payments]
        
        # Get fitness progress
        progress_entries = db.query(FitnessProgress).filter(
            FitnessProgress.customer_id == customer.id
        ).order_by(FitnessProgress.created_at.asc()).all()
        
        progress_list = [{
            "id": str(p.id),
            "customer_id": str(p.customer_id),
            "weight": p.weight,
            "body_fat": p.body_fat,
            "bmi": p.bmi,
            "created_at": p.created_at.isoformat() if p.created_at else None
        } for p in progress_entries]
        
        # Compute nutrition recommendations
        nutrition_rec = None
        if all(v is not None for v in [customer.age, customer.gender, customer.height_cm, customer.weight_kg, customer.activity_level, customer.goal]):
            from app.agents.nutrition_agent import calculate_nutrition_recommendation
            try:
                nutrition_rec = calculate_nutrition_recommendation(
                    age=customer.age,
                    gender=customer.gender,
                    height_cm=customer.height_cm,
                    weight_kg=customer.weight_kg,
                    activity_level=customer.activity_level,
                    goal=customer.goal
                )
            except Exception as e:
                print(f"Error calculating nutrition recommendations: {e}")
                
        return {
            "status": "success",
            "customer": {
                "id": str(customer.id),
                "full_name": customer.full_name,
                "phone": customer.phone,
                "email": customer.email,
                "address": customer.address,
                "emergency_contact": customer.emergency_contact,
                "notes": customer.notes,
                "age": customer.age,
                "gender": customer.gender,
                "height_cm": customer.height_cm,
                "weight_kg": customer.weight_kg,
                "activity_level": customer.activity_level,
                "goal": customer.goal,
                "body_fat": customer.body_fat,
                "target_weight": customer.target_weight,
                "bmi": customer.bmi,
                "created_at": customer.created_at.isoformat() if customer.created_at else None,
                "updated_at": customer.updated_at.isoformat() if customer.updated_at else None
            },
            "active_membership": active_mem,
            "memberships": membership_list,
            "attendance_count_30_days": attendance_count,
            "payments": payment_list,
            "fitness_progress": progress_list,
            "nutrition_recommendation": nutrition_rec
        }

# 2. Payment Tools
def record_payment(customer_id: str, membership_id: str, amount: float, payment_method: str, transaction_id: str = None):
    """Record a gym payment and mark the corresponding membership as PAID."""
    with ToolDBSession() as db:
        customer = db.query(Customer).filter(Customer.id == UUID(customer_id)).first()
        membership = db.query(Membership).filter(Membership.id == UUID(membership_id)).first()
        
        if not customer or not membership:
            return {"status": "error", "message": "Customer or membership record not found."}
        
        payment = Payment(
            customer_id=UUID(customer_id),
            membership_id=UUID(membership_id),
            amount=amount,
            payment_method=payment_method,
            transaction_id=transaction_id,
            status="PAID"
        )
        db.add(payment)
        
        # Update membership status
        membership.payment_status = "PAID"
        
        # Audit Log
        audit = AuditLog(action="RECORD_PAYMENT", details={"customer_id": customer_id, "amount": amount, "membership_id": membership_id})
        db.add(audit)
        
        db.flush()
        
        return {
            "status": "success",
            "message": f"Payment of ${amount:.2f} recorded successfully for {customer.full_name}.",
            "payment_id": str(payment.id)
        }

def generate_invoice(payment_id: str):
    """Mock-generate detailed information for printing or downloading an invoice."""
    with ToolDBSession() as db:
        payment = db.query(Payment).filter(Payment.id == UUID(payment_id)).first()
        if not payment:
            return {"status": "error", "message": f"Payment record {payment_id} not found."}
            
        customer = db.query(Customer).filter(Customer.id == payment.customer_id).first()
        membership = db.query(Membership).filter(Membership.id == payment.membership_id).first()
        
        return {
            "status": "success",
            "invoice_number": f"INV-{payment.id.hex[:8].upper()}",
            "payment_date": payment.payment_date.isoformat(),
            "customer_name": customer.full_name,
            "customer_phone": customer.phone,
            "membership_type": membership.membership_type,
            "valid_from": membership.start_date.isoformat(),
            "valid_to": membership.end_date.isoformat(),
            "amount": float(payment.amount),
            "payment_method": payment.payment_method,
            "transaction_id": payment.transaction_id or "N/A"
        }

# 3. Attendance Tools
def mark_attendance(customer_id: str):
    """Mark a customer present for today. Prevents duplicate check-ins on the same day."""
    with ToolDBSession() as db:
        customer = db.query(Customer).filter(Customer.id == UUID(customer_id)).first()
        if not customer:
            return {"status": "error", "message": "Customer not found."}
            
        today_start = datetime.combine(date.today(), datetime.min.time())
        today_end = datetime.combine(date.today(), datetime.max.time())
        
        # Check if already marked present today
        already_present = db.query(Attendance).filter(
            Attendance.customer_id == customer.id,
            Attendance.timestamp.between(today_start, today_end)
        ).first()
        
        if already_present:
            return {
                "status": "error",
                "message": f"{customer.full_name} is already checked-in today at {already_present.timestamp.strftime('%H:%M:%S')}."
            }
            
        attendance = Attendance(customer_id=customer.id)
        db.add(attendance)
        
        # Update audit logs
        audit = AuditLog(action="MARK_ATTENDANCE", details={"customer_id": customer_id, "name": customer.full_name})
        db.add(audit)
        
        return {
            "status": "success",
            "message": f"Successfully checked-in {customer.full_name}.",
            "timestamp": datetime.now().isoformat()
        }

def attendance_report(start_date: str = None, end_date: str = None):
    """Analyze daily footfall and provide attendance logs between dates."""
    with ToolDBSession() as db:
        # Default to last 7 days
        end_dt = datetime.strptime(end_date, "%Y-%m-%d") if end_date else datetime.now()
        start_dt = datetime.strptime(start_date, "%Y-%m-%d") if start_date else (end_dt - timedelta(days=7))
        
        # Daily footfall count query
        records = db.query(
            func.date_trunc('day', Attendance.timestamp).label('day'),
            func.count(Attendance.id).label('count')
        ).filter(
            Attendance.timestamp.between(start_dt, end_dt)
        ).group_by('day').order_by('day').all()
        
        footfall_data = []
        for r in records:
            footfall_data.append({
                "date": r.day.date().isoformat(),
                "count": r.count
            })
            
        # Overall activity ranking
        active_members = db.query(
            Customer.full_name,
            func.count(Attendance.id).label('att_count')
        ).join(Attendance).filter(
            Attendance.timestamp.between(start_dt, end_dt)
        ).group_by(Customer.id).order_by(func.count(Attendance.id).desc()).limit(5).all()
        
        most_active = [{"name": name, "count": count} for name, count in active_members]
        
        return {
            "status": "success",
            "start_date": start_dt.date().isoformat(),
            "end_date": end_dt.date().isoformat(),
            "daily_footfall": footfall_data,
            "most_active_members": most_active
        }

# 4. Membership Status & Recommendations
def membership_status(customer_id: str):
    """Retrieve membership validity, remaining days and color state."""
    with ToolDBSession() as db:
        membership = db.query(Membership).filter(
            Membership.customer_id == UUID(customer_id)
        ).order_by(Membership.end_date.desc()).first()
        
        if not membership:
            return {"status": "inactive", "message": "No membership on record.", "color": "red", "remaining_days": 0}
            
        today = date.today()
        remaining = (membership.end_date - today).days
        
        if remaining < 0:
            status = "expired"
            color = "red"
        elif remaining <= 7:
            status = "expiring_soon"
            color = "yellow"
        else:
            status = "active"
            color = "green"
            
        return {
            "status": status,
            "membership_type": membership.membership_type,
            "end_date": membership.end_date.isoformat(),
            "remaining_days": remaining,
            "color": color,
            "payment_status": membership.payment_status
        }

def renewal_recommendation(customer_id: str):
    """Analyze customer's attendance and active membership to suggest upgrade options."""
    with ToolDBSession() as db:
        customer = db.query(Customer).filter(Customer.id == UUID(customer_id)).first()
        if not customer:
            return {"status": "error", "message": "Customer not found."}
            
        # Get active membership
        active = db.query(Membership).filter(
            Membership.customer_id == customer.id
        ).order_by(Membership.end_date.desc()).first()
        
        if not active:
            return {"status": "error", "message": "No active membership to recommend renewal for."}
            
        # Count attendance in the last 30 days
        thirty_days_ago = datetime.now() - timedelta(days=30)
        att_count = db.query(Attendance).filter(
            Attendance.customer_id == customer.id,
            Attendance.timestamp >= thirty_days_ago
        ).count()
        
        recommendation = ""
        suggested_plan = ""
        discount = 0.0
        
        if att_count >= 16:
            suggested_plan = "Annual Gold Membership"
            recommendation = f"{customer.full_name} is a high-frequency visitor ({att_count} sessions/mo). Recommend upgrading to the Annual Gold plan for cost-efficiency. Offer a 10% loyalty discount."
            discount = 10.0
        elif att_count >= 8:
            suggested_plan = "Quarterly Standard Membership"
            recommendation = f"{customer.full_name} visits regularly ({att_count} sessions/mo). Suggest upgrading to the Quarterly plan to lock in lower monthly rates."
            discount = 5.0
        else:
            suggested_plan = "Monthly Flexible Membership"
            recommendation = f"{customer.full_name} has lower attendance ({att_count} sessions/mo). Recommend the Flexible Monthly renewal with a personal trainer add-on package to boost engagement."
            discount = 0.0
            
        return {
            "status": "success",
            "customer_name": customer.full_name,
            "current_plan": active.membership_type,
            "attendance_rate_30_days": att_count,
            "recommended_plan": suggested_plan,
            "recommendation_reason": recommendation,
            "discount_percentage": discount
        }

# 5. Notifications
def send_notification(customer_id: str, notification_type: str, message: str, channel: str):
    """Mock notification dispatch (WhatsApp, SMS, Email)."""
    with ToolDBSession() as db:
        customer = db.query(Customer).filter(Customer.id == UUID(customer_id)).first()
        if not customer:
            return {"status": "error", "message": "Customer not found."}
            
        # In a real app, this would connect to Twilio or SendGrid APIs.
        # We record the notification event in the AuditLog.
        audit_details = {
            "customer_id": customer_id,
            "customer_name": customer.full_name,
            "channel": channel,
            "type": notification_type,
            "message": message,
            "dispatched_at": datetime.now().isoformat()
        }
        
        audit = AuditLog(action=f"SEND_NOTIFICATION_{channel.upper()}", details=audit_details)
        db.add(audit)
        
        return {
            "status": "success",
            "message": f"Successfully sent {notification_type} notification via {channel} to {customer.full_name}.",
            "details": audit_details
        }

# 6. Business Insights & Churn Prediction
def business_insights():
    """Generate high-level SaaS business intelligence metrics."""
    with ToolDBSession() as db:
        today = date.today()
        
        # 1. Total Customer Count
        total_members = db.query(Customer).count()
        
        # 2. Active memberships
        active_memberships = db.query(Membership).filter(
            Membership.start_date <= today,
            Membership.end_date >= today
        ).count()
        
        # 3. Expiring within 7 days
        seven_days_out = today + timedelta(days=7)
        expiring_soon = db.query(Membership).filter(
            Membership.end_date.between(today, seven_days_out)
        ).count()
        
        # 4. Total revenue
        total_rev = db.query(func.sum(Payment.amount)).scalar() or 0.0
        
        # 5. Monthly revenue (current month)
        start_of_month = date(today.year, today.month, 1)
        monthly_rev = db.query(func.sum(Payment.amount)).filter(
            Payment.payment_date >= datetime.combine(start_of_month, datetime.min.time())
        ).scalar() or 0.0
        
        # 6. Outstanding payments (Overdue/Pending membership count)
        outstanding = db.query(func.sum(Membership.cost)).filter(
            Membership.payment_status.in_(["PENDING", "OVERDUE"])
        ).scalar() or 0.0
        
        # 7. Footfall trends (Today vs Yesterday)
        yesterday = today - timedelta(days=1)
        today_footfall = db.query(Attendance).filter(
            Attendance.timestamp.between(
                datetime.combine(today, datetime.min.time()),
                datetime.combine(today, datetime.max.time())
            )
        ).count()
        
        yesterday_footfall = db.query(Attendance).filter(
            Attendance.timestamp.between(
                datetime.combine(yesterday, datetime.min.time()),
                datetime.combine(yesterday, datetime.max.time())
            )
        ).count()
        
        footfall_comparison = ""
        if yesterday_footfall > 0:
            diff = ((today_footfall - yesterday_footfall) / yesterday_footfall) * 100
            footfall_comparison = f"Footfall is {'up' if diff >= 0 else 'down'} {abs(diff):.1f}% compared to yesterday."
        else:
            footfall_comparison = f"Today's footfall count is {today_footfall} members."
            
        insights = [
            f"Active members represent {((active_memberships/total_members)*100) if total_members else 0:.1f}% of total customer base.",
            f"Monthly revenue currently stands at ${float(monthly_rev):,.2f}.",
            f"Outstanding unpaid memberships sum to ${float(outstanding):,.2f}.",
            footfall_comparison,
            f"There are {expiring_soon} memberships expiring within the next 7 days requiring proactive outreach."
        ]
        
        return {
            "status": "success",
            "kpis": {
                "total_members": total_members,
                "active_members": active_memberships,
                "expiring_soon": expiring_soon,
                "total_revenue": float(total_rev),
                "monthly_revenue": float(monthly_rev),
                "outstanding_dues": float(outstanding),
                "today_footfall": today_footfall
            },
            "insights": insights
        }

def predict_churn(customer_id: str):
    """Predict churn score (0-100) and provide details based on membership, payments and attendance."""
    with ToolDBSession() as db:
        customer = db.query(Customer).filter(Customer.id == UUID(customer_id)).first()
        if not customer:
            return {"status": "error", "message": "Customer not found."}
            
        # Fetch active membership
        membership = db.query(Membership).filter(
            Membership.customer_id == customer.id
        ).order_by(Membership.end_date.desc()).first()
        
        # Fetch attendance in last 30 days
        thirty_days_ago = datetime.now() - timedelta(days=30)
        attendance_count = db.query(Attendance).filter(
            Attendance.customer_id == customer.id,
            Attendance.timestamp >= thirty_days_ago
        ).count()
        
        # Analyze churn score factors
        base_score = 15.0
        factors = []
        
        # Factor 1: Attendance frequency (Strongest Indicator)
        if attendance_count == 0:
            base_score += 45.0
            factors.append("No recorded gym attendance in the last 30 days (+45% risk)")
        elif attendance_count < 4:
            base_score += 25.0
            factors.append(f"Very low gym footfall ({attendance_count} visits/mo) (+25% risk)")
        elif attendance_count < 8:
            base_score += 10.0
            factors.append(f"Irregular gym footfall ({attendance_count} visits/mo) (+10% risk)")
        elif attendance_count > 16:
            base_score -= 20.0
            factors.append(f"Highly engaged member ({attendance_count} visits/mo) (-20% risk)")
            
        # Factor 2: Membership Expiry Status
        if not membership:
            base_score += 30.0
            factors.append("No membership duration on record (+30% risk)")
        else:
            today = date.today()
            remaining = (membership.end_date - today).days
            if remaining < 0:
                base_score += 35.0
                factors.append(f"Membership has already expired {abs(remaining)} days ago (+35% risk)")
            elif remaining <= 7:
                base_score += 20.0
                factors.append(f"Membership expires in {remaining} days (+20% risk)")
            elif remaining > 60:
                base_score -= 10.0
                factors.append(f"Long-term membership buffer ({remaining} days left) (-10% risk)")
                
        # Factor 3: Payment delays
        if membership and membership.payment_status in ["PENDING", "OVERDUE"]:
            base_score += 15.0
            factors.append("Outstanding dues pending collection (+15% risk)")
            
        # Clean final risk score bounded between 1% and 99%
        final_score = max(1.0, min(99.0, base_score))
        
        risk_level = "LOW"
        if final_score >= 70.0:
            risk_level = "CRITICAL"
        elif final_score >= 40.0:
            risk_level = "MEDIUM"
            
        return {
            "status": "success",
            "customer_id": customer_id,
            "customer_name": customer.full_name,
            "churn_score": round(final_score, 1),
            "risk_level": risk_level,
            "factors": factors,
            "summary": f"{customer.full_name} has a {round(final_score, 1)}% churn risk due to: {', '.join(factors[:2])}."
        }

# Expose a global registry mapping tools by name
MCP_TOOLS_REGISTRY = {
    "add_customer": add_customer,
    "update_customer": update_customer,
    "get_customer": get_customer,
    "record_payment": record_payment,
    "generate_invoice": generate_invoice,
    "mark_attendance": mark_attendance,
    "attendance_report": attendance_report,
    "membership_status": membership_status,
    "renewal_recommendation": renewal_recommendation,
    "send_notification": send_notification,
    "business_insights": business_insights,
    "predict_churn": predict_churn
}
