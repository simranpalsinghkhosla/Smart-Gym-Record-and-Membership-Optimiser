from io import BytesIO
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from datetime import datetime

def generate_pdf_invoice(invoice_data: dict) -> BytesIO:
    """Generates a professional PDF invoice using ReportLab."""
    buffer = BytesIO()
    p = canvas.Canvas(buffer, pagesize=letter)
    width, height = letter
    
    # Theme Colors
    primary_color = HexColor("#0F172A") # Deep Slate
    accent_color = HexColor("#3B82F6")  # Bright Blue
    neutral_grey = HexColor("#64748B")  # Muted Grey
    border_color = HexColor("#E2E8F0")  # Light Border
    
    # 1. Header background
    p.setFillColor(primary_color)
    p.rect(0, height - 100, width, 100, stroke=0, fill=1)
    
    # Header Title
    p.setFillColor(HexColor("#FFFFFF"))
    p.setFont("Helvetica-Bold", 24)
    p.drawString(40, height - 60, "SmartGym AI")
    
    p.setFont("Helvetica", 10)
    p.drawString(40, height - 80, "Premium SaaS Gym & Fitness Analytics")
    
    # Invoice Stamp
    p.setFont("Helvetica-Bold", 16)
    p.drawRightString(width - 40, height - 50, "INVOICE / RECEIPT")
    p.setFont("Helvetica", 10)
    p.drawRightString(width - 40, height - 75, f"Date: {invoice_data['payment_date'][:10]}")
    p.drawRightString(width - 40, height - 90, f"Invoice #: {invoice_data['invoice_number']}")
    
    # 2. Billing Info Section
    p.setFillColor(HexColor("#000000"))
    p.setFont("Helvetica-Bold", 12)
    p.drawString(40, height - 150, "Billed To:")
    
    p.setFont("Helvetica", 11)
    p.drawString(40, height - 170, f"Name: {invoice_data['customer_name']}")
    p.drawString(40, height - 185, f"Phone: {invoice_data['customer_phone']}")
    
    # Gym Info
    p.setFont("Helvetica-Bold", 12)
    p.drawString(width - 220, height - 150, "Issued By:")
    p.setFont("Helvetica", 11)
    p.drawString(width - 220, height - 170, "SmartGym AI HQ")
    p.drawString(width - 220, height - 185, "support@smartgymai.com")
    
    # Divider line
    p.setStrokeColor(border_color)
    p.setLineWidth(1)
    p.line(40, height - 210, width - 40, height - 210)
    
    # 3. Item Details Table Headers
    p.setFont("Helvetica-Bold", 11)
    p.setFillColor(primary_color)
    p.drawString(40, height - 240, "Membership Description")
    p.drawString(250, height - 240, "Billing Window")
    p.drawString(420, height - 240, "Payment Mode")
    p.drawRightString(width - 40, height - 240, "Amount")
    
    # Table Header Line
    p.setStrokeColor(primary_color)
    p.setLineWidth(1.5)
    p.line(40, height - 250, width - 40, height - 250)
    
    # Item Row
    p.setFillColor(HexColor("#1E293B"))
    p.setFont("Helvetica", 10)
    p.drawString(40, height - 280, f"{invoice_data['membership_type']} Plan")
    p.drawString(250, height - 280, f"{invoice_data['valid_from']} to {invoice_data['valid_to']}")
    p.drawString(420, height - 280, invoice_data['payment_method'])
    p.drawRightString(width - 40, height - 280, f"${invoice_data['amount']:.2f}")
    
    # Divider line
    p.setStrokeColor(border_color)
    p.setLineWidth(1)
    p.line(40, height - 310, width - 40, height - 310)
    
    # 4. Total and Notes
    p.setFont("Helvetica-Bold", 12)
    p.setFillColor(primary_color)
    p.drawString(40, height - 360, "Transaction Details:")
    p.setFont("Helvetica", 10)
    p.setFillColor(neutral_grey)
    p.drawString(40, height - 380, f"Txn ID: {invoice_data['transaction_id']}")
    p.drawString(40, height - 395, "Status: PAID / COMPLETED")
    
    # Total Box
    p.setFillColor(HexColor("#F8FAFC"))
    p.rect(width - 240, height - 390, 200, 50, stroke=1, fill=1)
    p.setFillColor(primary_color)
    p.setFont("Helvetica-Bold", 12)
    p.drawString(width - 230, height - 375, "Total Received:")
    p.drawRightString(width - 50, height - 375, f"${invoice_data['amount']:.2f}")
    
    # Footer Note
    p.setFillColor(neutral_grey)
    p.setFont("Helvetica-Oblique", 9)
    p.drawCentredString(width / 2.0, 50, "Thank you for training with SmartGym AI!")
    p.drawCentredString(width / 2.0, 35, "This is a computer generated receipt and does not require a physical signature.")
    
    p.showPage()
    p.save()
    buffer.seek(0)
    return buffer
