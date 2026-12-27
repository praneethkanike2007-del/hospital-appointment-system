import type {
  ApiResponse,
  Appointment,
  AuthPayload,
  Department,
  Doctor,
  HealthResponse,
  MePayload,
  PatientWithStats,
  User,
} from "../types";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";
export const TOKEN_STORAGE_KEY = "hospital_app_jwt";

export class ApiError extends Error {
  status: number;
  errors?: string[];

  constructor(message: string, status: number, errors?: string[]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }
}

let unauthorizedHandler: ((reason?: string) => void) | null = null;

export const registerUnauthorizedHandler = (handler: ((reason?: string) => void) | null) => {
  unauthorizedHandler = handler;
};

export const getStoredToken = (): string | null => {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
};

export const setStoredToken = (token: string | null) => {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
};

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  skipAuthRedirect?: boolean;
}

async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, skipAuthRedirect = false } = options;
  const headers: Record<string, string> = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const token = getStoredToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let payload: Record<string, unknown> | null = null;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      (payload && typeof payload.message === "string" && payload.message) ||
      (response.status >= 500
        ? `Server error (HTTP ${response.status}). Please ensure the backend server is running.`
        : `Request failed with status ${response.status}`);
    const errors =
      payload && Array.isArray(payload.errors)
        ? payload.errors.filter((item): item is string => typeof item === "string")
        : undefined;

    if (response.status === 401 && !skipAuthRedirect && unauthorizedHandler) {
      unauthorizedHandler(message);
    }

    throw new ApiError(message, response.status, errors);
  }

  return payload as T;
}

export const healthApi = {
  check: () => apiRequest<HealthResponse>("/health", { skipAuthRedirect: true }),
};

export const authApi = {
  registerPatient: (data: { name: string; email: string; password: string; phone?: string }) =>
    apiRequest<ApiResponse<AuthPayload>>("/auth/register", {
      method: "POST",
      body: data,
      skipAuthRedirect: true,
    }),

  login: (data: { email: string; password: string }) =>
    apiRequest<ApiResponse<AuthPayload>>("/auth/login", {
      method: "POST",
      body: data,
      skipAuthRedirect: true,
    }),

  getMe: () => apiRequest<ApiResponse<MePayload>>("/auth/me"),

  updateMe: (data: { name?: string; phone?: string }) =>
    apiRequest<ApiResponse<MePayload>>("/auth/me", {
      method: "PUT",
      body: data,
    }),
};

export const departmentApi = {
  getAll: (params?: { isActive?: boolean; search?: string }) => {
    const query = new URLSearchParams();
    if (params?.isActive !== undefined) query.set("isActive", String(params.isActive));
    if (params?.search) query.set("search", params.search);
    const qs = query.toString();
    return apiRequest<ApiResponse<Department[]>>(`/departments${qs ? `?${qs}` : ""}`);
  },

  getById: (id: string) =>
    apiRequest<ApiResponse<{ department: Department; doctors: Doctor[] }>>(`/departments/${id}`),

  create: (data: { name: string; description?: string; location?: string; isActive?: boolean }) =>
    apiRequest<ApiResponse<Department>>("/departments", { method: "POST", body: data }),

  update: (
    id: string,
    data: { name?: string; description?: string; location?: string; isActive?: boolean }
  ) => apiRequest<ApiResponse<Department>>(`/departments/${id}`, { method: "PUT", body: data }),

  remove: (id: string) =>
    apiRequest<ApiResponse<null>>(`/departments/${id}`, { method: "DELETE" }),
};

export const doctorApi = {
  getAll: (params?: {
    department?: string;
    specialization?: string;
    isAvailable?: boolean;
    search?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.department) query.set("department", params.department);
    if (params?.specialization) query.set("specialization", params.specialization);
    if (params?.isAvailable !== undefined) query.set("isAvailable", String(params.isAvailable));
    if (params?.search) query.set("search", params.search);
    const qs = query.toString();
    return apiRequest<ApiResponse<Doctor[]>>(`/doctors${qs ? `?${qs}` : ""}`);
  },

  getMe: () => apiRequest<ApiResponse<Doctor>>("/doctors/me"),

  getById: (id: string) => apiRequest<ApiResponse<Doctor>>(`/doctors/${id}`),

  updateMe: (data: {
    name?: string;
    phone?: string;
    qualification?: string;
    experienceYears?: number;
    consultationFee?: number;
    availableDays?: string[];
    availableSlots?: string[];
    bio?: string;
    isAvailable?: boolean;
  }) => apiRequest<ApiResponse<Doctor>>("/doctors/me", { method: "PUT", body: data }),

  create: (data: Record<string, unknown>) =>
    apiRequest<ApiResponse<Doctor>>("/doctors", { method: "POST", body: data }),

  update: (id: string, data: Record<string, unknown>) =>
    apiRequest<ApiResponse<Doctor>>(`/doctors/${id}`, { method: "PUT", body: data }),

  remove: (id: string) =>
    apiRequest<ApiResponse<null>>(`/doctors/${id}`, { method: "DELETE" }),
};

export const appointmentApi = {
  getAll: (params?: {
    status?: string;
    date?: string;
    doctor?: string;
    patient?: string;
    department?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.date) query.set("date", params.date);
    if (params?.doctor) query.set("doctor", params.doctor);
    if (params?.patient) query.set("patient", params.patient);
    if (params?.department) query.set("department", params.department);
    const qs = query.toString();
    return apiRequest<ApiResponse<Appointment[]>>(`/appointments${qs ? `?${qs}` : ""}`);
  },

  getById: (id: string) => apiRequest<ApiResponse<Appointment>>(`/appointments/${id}`),

  book: (data: {
    doctor: string;
    appointmentDate: string;
    timeSlot: string;
    reason: string;
    notes?: string;
  }) => apiRequest<ApiResponse<Appointment>>("/appointments", { method: "POST", body: data }),

  cancel: (id: string, cancellationReason?: string) =>
    apiRequest<ApiResponse<Appointment>>(`/appointments/${id}/cancel`, {
      method: "PATCH",
      body: { cancellationReason },
    }),

  updateStatus: (
    id: string,
    data: { status: string; notes?: string; cancellationReason?: string }
  ) =>
    apiRequest<ApiResponse<Appointment>>(`/appointments/${id}/status`, {
      method: "PATCH",
      body: data,
    }),
};

export const patientApi = {
  getAll: (params?: { search?: string; isActive?: boolean }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set("search", params.search);
    if (params?.isActive !== undefined) query.set("isActive", String(params.isActive));
    const qs = query.toString();
    return apiRequest<ApiResponse<PatientWithStats[]>>(`/patients${qs ? `?${qs}` : ""}`);
  },

  getById: (id: string) =>
    apiRequest<ApiResponse<{ patient: User; appointments: Appointment[] }>>(`/patients/${id}`),

  create: (data: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    isActive?: boolean;
  }) => apiRequest<ApiResponse<User>>("/patients", { method: "POST", body: data }),

  update: (
    id: string,
    data: { name?: string; email?: string; phone?: string; isActive?: boolean }
  ) => apiRequest<ApiResponse<User>>(`/patients/${id}`, { method: "PUT", body: data }),

  remove: (id: string) =>
    apiRequest<ApiResponse<null>>(`/patients/${id}`, { method: "DELETE" }),
};
