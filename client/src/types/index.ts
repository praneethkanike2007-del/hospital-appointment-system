export type UserRole = "PATIENT" | "DOCTOR" | "ADMIN";

export type AppointmentStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";

export interface User {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Department {
  _id: string;
  name: string;
  description: string;
  location: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Doctor {
  _id: string;
  user: Pick<User, "_id" | "name" | "email" | "phone" | "role" | "isActive">;
  department: Pick<Department, "_id" | "name" | "description" | "location" | "isActive">;
  specialization: string;
  qualification: string;
  experienceYears: number;
  consultationFee: number;
  availableDays: string[];
  availableSlots: string[];
  bio: string;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Appointment {
  _id: string;
  patient: Pick<User, "_id" | "name" | "email" | "phone">;
  doctor: {
    _id: string;
    specialization: string;
    qualification: string;
    consultationFee: number;
    user: Pick<User, "_id" | "name" | "email" | "phone">;
    department: Pick<Department, "_id" | "name" | "location">;
  };
  department: Pick<Department, "_id" | "name" | "location">;
  appointmentDate: string;
  timeSlot: string;
  reason: string;
  status: AppointmentStatus;
  notes: string;
  cancellationReason: string;
  cancelledBy: Pick<User, "_id" | "name" | "role"> | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientWithStats extends User {
  appointmentCount: number;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  count?: number;
  data: T;
  errors?: string[];
}

export interface AuthPayload {
  user: User;
  token: string;
  doctorProfile?: Doctor;
}

export interface MePayload {
  user: User;
  doctorProfile?: Doctor;
}

export interface HealthResponse {
  success: boolean;
  status: string;
  database: string;
  uptime: number;
  timestamp: string;
}
