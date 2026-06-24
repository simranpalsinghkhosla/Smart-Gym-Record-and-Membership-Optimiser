import asyncio
from datetime import date, timedelta
from sqlalchemy.orm import Session
from app.core.database import SessionLocal
from app.models.db_models import Membership, Customer
from app.mcp.tools import send_notification

async def check_expiries_and_notify():
    """Scans the database for membership statuses and logs warnings/notifs."""
    while True:
        try:
            db = SessionLocal()
            today = date.today()
            
            # 1. Expiring in 7 days
            in_7_days = today + timedelta(days=7)
            expiring_7 = db.query(Membership).filter(Membership.end_date == in_7_days).all()
            for mem in expiring_7:
                send_notification(
                    customer_id=str(mem.customer_id),
                    notification_type="MEMBERSHIP_EXPIRING_7_DAYS",
                    message=f"Hi! Your membership is expiring in 7 days (on {mem.end_date}). Renew now to keep training!",
                    channel="whatsapp"
                )
                
            # 2. Expiring in 3 days
            in_3_days = today + timedelta(days=3)
            expiring_3 = db.query(Membership).filter(Membership.end_date == in_3_days).all()
            for mem in expiring_3:
                send_notification(
                    customer_id=str(mem.customer_id),
                    notification_type="MEMBERSHIP_EXPIRING_3_DAYS",
                    message=f"Urgent reminder: Your membership is expiring in 3 days (on {mem.end_date}). Renew today!",
                    channel="sms"
                )
                
            # 3. Expired today
            expired_today = db.query(Membership).filter(Membership.end_date == today).all()
            for mem in expired_today:
                send_notification(
                    customer_id=str(mem.customer_id),
                    notification_type="MEMBERSHIP_EXPIRED",
                    message="Your membership has expired. We hope to see you back soon! Please contact the front desk to renew.",
                    channel="email"
                )
                
            # 4. Overdue payment reminders
            overdue_mems = db.query(Membership).filter(
                Membership.end_date < today,
                Membership.payment_status.in_(["PENDING", "OVERDUE"])
            ).all()
            for mem in overdue_mems:
                # Mark membership status as overdue if it isn't already
                if mem.payment_status != "OVERDUE":
                    mem.payment_status = "OVERDUE"
                    db.commit()
                send_notification(
                    customer_id=str(mem.customer_id),
                    notification_type="PAYMENT_OVERDUE",
                    message="You have outstanding dues for your expired membership. Please settle your account.",
                    channel="sms"
                )
                
            db.close()
        except Exception as e:
            print(f"Error in scheduler routine: {str(e)}")
            
        # Run once every 24 hours (86400 seconds)
        await asyncio.sleep(86400)
