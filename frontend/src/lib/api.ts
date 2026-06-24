import axios from "axios";

const API_BASE = "http://localhost:8000/api/v1";

export const api = axios.create({
  baseURL: API_BASE,
  headers: {
    "Content-Type": "application/json",
  },
});

// Interceptor to inject JWT Authorization token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

// Interceptor to auto-refresh expired access token
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshToken = localStorage.getItem("refresh_token");
      if (refreshToken) {
        try {
          // call refresh endpoint
          const res = await api.post("/auth/login", params, {
            headers: { "Content-Type": "application/x-www-form-urlencoded" }
          });
          
          console.log("LOGIN RESPONSE:", res.data);
          
          localStorage.setItem("access_token", res.data.access_token);
          localStorage.setItem("refresh_token", res.data.refresh_token);
          
          originalRequest.headers.Authorization = `Bearer ${access_token}`;
          return api(originalRequest);
        } catch (refreshError) {
          // Refresh failed - clean storage and redirect to login
          localStorage.removeItem("access_token");
          localStorage.removeItem("refresh_token");
          if (typeof window !== "undefined") {
            window.location.href = "/login";
          }
        }
      }
    }
    return Promise.reject(error);
  }
);

// Auth Services
export const authService = {
  login: async (email: string, password: string) => {
    const params = new URLSearchParams();
    params.append("username", email);
    params.append("password", password);
    const res = await api.post("/auth/login", params, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" }
    });
    localStorage.setItem("access_token", res.data.access_token);
    localStorage.setItem("refresh_token", res.data.refresh_token);
    return res.data;
  },
  register: async (data: any) => {
    const res = await api.post("/auth/register", data);
    return res.data;
  },
  getCurrentUser: async () => {
    const res = await api.get("/auth/me");
    return res.data;
  },
  logout: () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
  }
};

// Customer Services
export const customerService = {
  list: async (search?: string) => {
    const res = await api.get("/customers/", { params: { search } });
    return res.data;
  },
  create: async (data: any) => {
    const res = await api.post("/customers/", data);
    return res.data;
  },
  getProfile: async (id: string) => {
    const res = await api.get(`/customers/${id}`);
    return res.data;
  },
  update: async (id: string, data: any) => {
    const res = await api.put(`/customers/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    await api.delete(`/customers/${id}`);
  },
  getNutrition: async (id: string) => {
    const res = await api.get(`/customers/${id}/nutrition`);
    return res.data;
  },
  getProgress: async (id: string) => {
    const res = await api.get(`/customers/${id}/progress`);
    return res.data;
  },
  addProgress: async (id: string, data: { weight: number; body_fat?: number }) => {
    const res = await api.post(`/customers/${id}/progress`, data);
    return res.data;
  },
  exportUrl: () => `${API_BASE}/customers/export`
};

// Membership Services
export const membershipService = {
  create: async (data: any) => {
    const res = await api.post("/memberships/", data);
    return res.data;
  },
  getStatus: async (customerId: string) => {
    const res = await api.get(`/memberships/status/${customerId}`);
    return res.data;
  },
  getRecommend: async (customerId: string) => {
    const res = await api.get(`/memberships/recommend/${customerId}`);
    return res.data;
  },
  update: async (id: string, data: any) => {
    const res = await api.put(`/memberships/${id}`, data);
    return res.data;
  }
};

// Payment Services
export const paymentService = {
  list: async () => {
    const res = await api.get("/payments/");
    return res.data;
  },
  create: async (data: any) => {
    const res = await api.post("/payments/", data);
    return res.data;
  },
  getCashflow: async () => {
    const res = await api.get("/payments/dashboard/cashflow");
    return res.data;
  },
  getInvoiceBlob: async (paymentId: string) => {
    const res = await api.get(`/payments/${paymentId}/invoice`, { responseType: "blob" });
    return res.data;
  }
};

// Attendance Services
export const attendanceService = {
  list: async () => {
    const res = await api.get("/attendance/");
    return res.data;
  },
  checkIn: async (customerId: string) => {
    const res = await api.post("/attendance/", { customer_id: customerId });
    return res.data;
  },
  getReport: async (start?: string, end?: string) => {
    const res = await api.get("/attendance/report", { params: { start_date: start, end_date: end } });
    return res.data;
  },
  getAnalytics: async () => {
    const res = await api.get("/attendance/analytics");
    return res.data;
  }
};

// Assistant Chat Services
export const assistantService = {
  ask: async (message: string) => {
    const res = await api.post("/assistant/chat", { message });
    return res.data;
  }
};
