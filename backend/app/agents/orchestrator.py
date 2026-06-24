import re
import json
from datetime import datetime, date
from typing import Dict, List, Optional, Any
from app.core.config import settings
from app.mcp.tools import MCP_TOOLS_REGISTRY, get_customer

class Agent:
    def __init__(self, name: str, description: str, tools: List[str]):
        self.name = name
        self.description = description
        self.tools = tools

    def execute_tool(self, tool_name: str, **kwargs) -> Any:
        if tool_name not in self.tools:
            return {"status": "error", "message": f"Tool {tool_name} not allowed for Agent {self.name}."}
        tool_func = MCP_TOOLS_REGISTRY.get(tool_name)
        if not tool_func:
            return {"status": "error", "message": f"Tool {tool_name} not registered in MCP Server."}
        try:
            return tool_func(**kwargs)
        except Exception as e:
            return {"status": "error", "message": f"Tool execution failed: {str(e)}"}

class CustomerAgent(Agent):
    def __init__(self):
        super().__init__(
            name="Customer Agent",
            description="Manages customer accounts, searches, creations, and profile queries.",
            tools=["add_customer", "update_customer", "get_customer"]
        )

class MembershipAgent(Agent):
    def __init__(self):
        super().__init__(
            name="Membership Agent",
            description="Calculates remaining membership days, expiries, and plans upgrade paths.",
            tools=["membership_status", "renewal_recommendation"]
        )

class PaymentAgent(Agent):
    def __init__(self):
        super().__init__(
            name="Payment Agent",
            description="Tracks incoming payments, calculates outstanding invoices, and archives collections.",
            tools=["record_payment", "generate_invoice"]
        )

class AttendanceAgent(Agent):
    def __init__(self):
        super().__init__(
            name="Attendance Agent",
            description="Records check-ins, calculates daily traffic flow, and evaluates high-attendance days.",
            tools=["mark_attendance", "attendance_report"]
        )

class AnalyticsAgent(Agent):
    def __init__(self):
        super().__init__(
            name="Analytics Agent",
            description="Provides SaaS business intelligence, cash flow trends, and occupancy insights.",
            tools=["business_insights"]
        )

class NotificationAgent(Agent):
    def __init__(self):
        super().__init__(
            name="Notification Agent",
            description="Dispatches mock SMS, WhatsApp messages, and emails to members.",
            tools=["send_notification"]
        )

class ChurnPredictionAgent(Agent):
    def __init__(self):
        super().__init__(
            name="Churn Prediction Agent",
            description="Evaluates customer logs to calculate risk probability of cancellation.",
            tools=["predict_churn"]
        )

class AgentOrchestrator:
    def __init__(self):
        self.agents = {
            "customer": CustomerAgent(),
            "membership": MembershipAgent(),
            "payment": PaymentAgent(),
            "attendance": AttendanceAgent(),
            "analytics": AnalyticsAgent(),
            "notification": NotificationAgent(),
            "churn": ChurnPredictionAgent()
        }

    def route_and_execute(self, query: str) -> Dict[str, Any]:
        logs = []
        logs.append("Routing query via local Agent Orchestrator...")
        return self._run_rule_based_flow(query, logs)

    def _run_rule_based_flow(self, query: str, logs: List[str]) -> Dict[str, Any]:
        query_lower = query.lower()
        
        # 1. Churn Prediction Agent
        if "churn" in query_lower or "leave" in query_lower or "risk" in query_lower:
            agent = self.agents["churn"]
            logs.append(f"[{agent.name}] Activated. Matching churn query.")
            
            # Extract name or ID if possible
            cust_name = self._extract_customer_name(query)
            if not cust_name:
                return {
                    "response": "Please specify which member's churn probability you'd like to check (e.g. 'Predict churn for John Doe').",
                    "agent_logs": logs
                }
                
            cust_res = get_customer(cust_name)
            if cust_res.get("status") == "error":
                return {"response": cust_res.get("message"), "agent_logs": logs}
                
            cust_id = cust_res["customer"]["id"]
            churn_res = agent.execute_tool("predict_churn", customer_id=cust_id)
            
            if churn_res.get("status") == "error":
                return {"response": churn_res.get("message"), "agent_logs": logs}
                
            msg = (
                f"**Churn Risk Analysis for {churn_res['customer_name']}**:\n"
                f"- Risk Score: **{churn_res['churn_score']}%** (Level: {churn_res['risk_level']})\n"
                f"- Key Factors:\n"
                + "\n".join([f"  * {f}" for f in churn_res["factors"]])
            )
            return {"response": msg, "agent_logs": logs}

        # 2. Analytics Agent
        elif "insight" in query_lower or "revenue" in query_lower or "sales" in query_lower or "metric" in query_lower or "kpi" in query_lower:
            agent = self.agents["analytics"]
            logs.append(f"[{agent.name}] Activated. Analyzing business statistics.")
            
            res = agent.execute_tool("business_insights")
            if res.get("status") == "error":
                return {"response": "Could not compute business insights at this time.", "agent_logs": logs}
                
            kpi = res["kpis"]
            msg = (
                f"### Gym Analytics & Insights Summary\n\n"
                f"* **Total Active Members**: {kpi['active_members']} / {kpi['total_members']}\n"
                f"* **Monthly Cash Collection**: ${kpi['monthly_revenue']:,.2f}\n"
                f"* **Outstanding Receivables**: ${kpi['outstanding_dues']:,.2f}\n"
                f"* **Today's Footfall**: {kpi['today_footfall']} members\n\n"
                f"**Strategic Recommendations**:\n"
                + "\n".join([f"- {insight}" for insight in res["insights"]])
            )
            return {"response": msg, "agent_logs": logs}

        # 3. Attendance Agent
        elif "attendance" in query_lower or "footfall" in query_lower or "checked in" in query_lower or "present" in query_lower:
            agent = self.agents["attendance"]
            logs.append(f"[{agent.name}] Activated. Checking attendance databases.")
            
            # Check if checking in a member or running reports
            if "check in" in query_lower or "mark present" in query_lower:
                cust_name = self._extract_customer_name(query)
                if not cust_name:
                    return {"response": "Please specify the customer name you want to check-in.", "agent_logs": logs}
                cust_res = get_customer(cust_name)
                if cust_res.get("status") == "error":
                    return {"response": cust_res.get("message"), "agent_logs": logs}
                
                check_in = agent.execute_tool("mark_attendance", customer_id=cust_res["customer"]["id"])
                return {"response": check_in.get("message"), "agent_logs": logs}
            
            # Return overall report
            report = agent.execute_tool("attendance_report")
            if report.get("status") == "error":
                return {"response": "Failed to compile attendance reports.", "agent_logs": logs}
                
            active_list = "\n".join([f"  * {m['name']} ({m['count']} check-ins)" for m in report["most_active_members"]])
            msg = (
                f"### Gym Attendance Logs\n"
                f"- **Reporting Period**: {report['start_date']} to {report['end_date']}\n"
                f"- **Most Active Members**:\n{active_list if active_list else '  * No attendance logged yet.'}"
            )
            return {"response": msg, "agent_logs": logs}

        # 4. Membership / Renewal Agent
        elif "expire" in query_lower or "expiry" in query_lower or "renew" in query_lower or "days left" in query_lower:
            agent = self.agents["membership"]
            logs.append(f"[{agent.name}] Activated. Verifying membership details.")
            
            cust_name = self._extract_customer_name(query)
            if not cust_name:
                # If they ask generally about expiring memberships
                insights_res = self.agents["analytics"].execute_tool("business_insights")
                kpis = insights_res.get("kpis", {})
                return {
                    "response": f"There are currently **{kpis.get('expiring_soon', 0)}** memberships expiring within the next 7 days. If you'd like to check a specific member, ask: 'Check expiry for [Name]'.",
                    "agent_logs": logs
                }
                
            cust_res = get_customer(cust_name)
            if cust_res.get("status") == "error":
                return {"response": cust_res.get("message"), "agent_logs": logs}
                
            cust_id = cust_res["customer"]["id"]
            status = agent.execute_tool("membership_status", customer_id=cust_id)
            rec = agent.execute_tool("renewal_recommendation", customer_id=cust_id)
            
            msg = (
                f"### Membership Details for {cust_res['customer']['full_name']}\n"
                f"- **Plan Type**: {status.get('membership_type', 'N/A')}\n"
                f"- **End Date**: {status.get('end_date', 'N/A')} (**{status.get('remaining_days', 0)}** days remaining)\n"
                f"- **Status**: {status.get('status', 'N/A').upper()} (Color Code: {status.get('color', 'grey')})\n"
                f"- **Payment Status**: {status.get('payment_status', 'N/A')}\n\n"
                f"**Renewal Upgrade Recommendation**:\n"
                f"  * {rec.get('recommendation_reason', 'No specific upgrades recommended.')}"
            )
            return {"response": msg, "agent_logs": logs}

        # 5. Customer Agent
        elif "customer" in query_lower or "member" in query_lower or "profile" in query_lower or "phone" in query_lower or "who is" in query_lower:
            agent = self.agents["customer"]
            logs.append(f"[{agent.name}] Activated. Fetching profile logs.")
            
            cust_name = self._extract_customer_name(query)
            if not cust_name:
                return {"response": "Please specify the customer name or phone number you are looking for.", "agent_logs": logs}
                
            res = agent.execute_tool("get_customer", customer_id_or_name=cust_name)
            if res.get("status") == "error":
                return {"response": res.get("message"), "agent_logs": logs}
                
            cust = res["customer"]
            active_m = res["active_membership"]
            
            msg = (
                f"### Member Profile: {cust['full_name']}\n"
                f"* **Phone**: {cust['phone']}\n"
                f"* **Email**: {cust['email'] or 'N/A'}\n"
                f"* **Emergency Contact**: {cust['emergency_contact'] or 'N/A'}\n"
                f"* **Notes**: {cust['notes'] or 'None'}\n\n"
                f"**Current Plan**: {active_m['type'] if active_m else 'None'}\n"
                f"**Remaining Days**: {active_m['remaining_days'] if active_m else 0} days\n"
                f"**Payment Status**: {active_m['payment_status'] if active_m else 'N/A'}"
            )
            return {"response": msg, "agent_logs": logs}

        # General help response
        return {
            "response": "Hello! I am your SmartGym AI Assistant. You can ask me questions about member registration, monthly revenue trends, peak footfall hours, membership expiries, or request churn probability scores.",
            "agent_logs": logs
        }

    def _extract_customer_name(self, query: str) -> Optional[str]:
        # Regex to try and match names in common formulations:
        # "churn for John Doe", "expiry of John", "find John", "profile for John Doe"
        patterns = [
            r"(?:for|of|find|predict|check|about)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)\b",
            r"(?:is|who is)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)\b"
        ]
        for p in patterns:
            match = re.search(p, query, re.IGNORECASE)
            if match:
                name = match.group(1).strip()
                # Clean up if name matches query filler words
                if name.lower() not in ["churn", "payment", "revenue", "expiry", "attendance", "membership", "customer", "member"]:
                    return name
        return None
