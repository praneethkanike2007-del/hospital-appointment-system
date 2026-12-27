# Hospital Appointment Management System (Backend API)

A complete RESTful backend API for managing hospital departments, doctors, patients, and medical appointments, built with **Node.js**, **Express.js**, **MongoDB**, **Mongoose**, **bcrypt**, and **JWT**.

---

## Features

- **Authentication & Security**
  - Public patient registration (`PATIENT` role enforced server-side; client-supplied roles are ignored)
  - Unified login endpoint for `PATIENT`, `DOCTOR`, and `ADMIN`
  - Password hashing with `bcrypt` (`select: false` + JSON transform to never expose password hashes)
  - Stateless JWT authentication (`Authorization: Bearer <token>`)
  - Role-based access control (`401` for unauthenticated, `403` for unauthorized roles)
- **Departments Management**
  - Admin CRUD for hospital departments with case-insensitive uniqueness checks
  - Public browsing and search for departments
  - Referential integrity check preventing deletion of departments with assigned doctors
- **Doctors Management**
  - Admin creation and management of doctor accounts and profiles (`User` + `Doctor`)
  - Public listing and filtering by department, specialization, availability, and search query
  - Doctor self-profile endpoint (`GET /api/doctors/me`)
- **Appointments & Conflict Prevention**
  - Patients can book appointments, view only their own appointments, and cancel their own appointments
  - Doctors can view only their assigned appointments and update permitted statuses
  - Admins can view and manage all appointments
  - Rejects past appointment dates and past same-day time slots
  - Prevents double-booking a doctor at the same date and time slot (enforced both in controller validation and via a MongoDB partial unique index)
  - Cancelled slots are automatically freed for re-booking
- **Validation, Error Handling & Health Check**
  - Input validation across all endpoints
  - Centralized 404 and error-handling middleware (CastError, ValidationError, duplicate keys, JWT errors)
  - Health-check endpoint (`GET /api/health`) reporting server and MongoDB status

---

## Folder Structure

```text
HospitalAppointmentSystem/
├── config/
│   └── db.js
├── controllers/
│   ├── appointmentController.js
│   ├── authController.js
│   ├── departmentController.js
│   └── doctorController.js
├── middleware/
│   ├── authMiddleware.js
│   ├── errorMiddleware.js
│   └── roleMiddleware.js
├── models/
│   ├── Appointment.js
│   ├── Department.js
│   ├── Doctor.js
│   └── User.js
├── routes/
│   ├── appointmentRoutes.js
│   ├── authRoutes.js
│   ├── departmentRoutes.js
│   └── doctorRoutes.js
├── tests/
│   └── api.test.js
├── .env.example
├── .gitignore
├── package.json
├── README.md
└── server.js
```

---

## Environment Variables

Copy `.env.example` to `.env` and configure the following variables:

| Variable | Description | Example |
| --- | --- | --- |
| `PORT` | Port the Express server listens on | `5000` |
| `NODE_ENV` | Runtime environment (`development` or `production`) | `development` |
| `MONGO_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/hospital_appointment_system` |
| `JWT_SECRET` | Secret key used to sign and verify JWT tokens | `your_long_random_secret_key` |
| `JWT_EXPIRES_IN` | JWT expiration duration | `7d` |
| `ADMIN_NAME` | Optional initial Admin display name | `System Admin` |
| `ADMIN_EMAIL` | Optional initial Admin email (seeded on startup if missing) | `admin@hospital.local` |
| `ADMIN_PASSWORD` | Optional initial Admin password (min 6 chars) | `ChangeMeAdmin123!` |

> **Security Note:** Never commit `.env` to version control. `.gitignore` already excludes `.env`.

---

## Getting Started

### Prerequisites

- **Node.js** (v18+ recommended; tested on v24)
- **MongoDB** running locally at `mongodb://127.0.0.1:27017`

### Installation & Running

1. Install dependencies (already installed if `node_modules` exists):
   ```bash
   npm install
   ```

2. Configure `.env` from `.env.example`:
   ```bash
   cp .env.example .env
   ```

3. Start the server:
   - **Production mode:**
     ```bash
     npm start
     ```
   - **Development mode (with nodemon):**
     ```bash
     npm run dev
     ```

4. Run the automated integration test suite:
   ```bash
   node --test tests/api.test.js
   ```

---

## API Reference

### Health & Welcome

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/` | Public | Welcome message |
| `GET` | `/api/health` | Public | Server & MongoDB connection health check |

### Authentication (`/api/auth`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a new `PATIENT` account |
| `POST` | `/api/auth/login` | Public | Login for `PATIENT`, `DOCTOR`, and `ADMIN` |
| `GET` | `/api/auth/me` | Authenticated | Get currently logged-in user profile |

### Departments (`/api/departments`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/departments` | Public | List departments (supports `?isActive=true&search=cardio`) |
| `GET` | `/api/departments/:id` | Public | Get department details and its doctors |
| `POST` | `/api/departments` | `ADMIN` | Create a new department |
| `PUT` | `/api/departments/:id` | `ADMIN` | Update a department |
| `DELETE` | `/api/departments/:id` | `ADMIN` | Delete a department (blocked if doctors are assigned) |

### Doctors (`/api/doctors`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/doctors` | Public | List doctors (supports `?department=&specialization=&isAvailable=&search=`) |
| `GET` | `/api/doctors/me` | `DOCTOR` | View logged-in doctor's own profile |
| `GET` | `/api/doctors/:id` | Public | Get a doctor profile by ID |
| `POST` | `/api/doctors` | `ADMIN` | Create a doctor user account & doctor profile |
| `PUT` | `/api/doctors/:id` | `ADMIN` | Update doctor profile and basic user details |
| `DELETE` | `/api/doctors/:id` | `ADMIN` | Delete doctor (blocked if active appointments exist) |

### Appointments (`/api/appointments`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/appointments` | `PATIENT` | Book a new appointment (`YYYY-MM-DD` & `HH:MM`) |
| `GET` | `/api/appointments` | Authenticated | List appointments scoped to role (`PATIENT`, `DOCTOR`, or `ADMIN`) |
| `GET` | `/api/appointments/:id` | Authenticated | View a single appointment (ownership/assignment enforced) |
| `PATCH` | `/api/appointments/:id/cancel` | `PATIENT` (own), `ADMIN` | Cancel an appointment (`PENDING` or `CONFIRMED`) |
| `PATCH` | `/api/appointments/:id/status` | `DOCTOR` (assigned), `ADMIN` | Update appointment status (`CONFIRMED`, `COMPLETED`, `CANCELLED`) |

---

## Example Requests

### 1. Register Patient
```json
POST /api/auth/register
{
  "name": "Alice Patient",
  "email": "alice@example.com",
  "password": "password123",
  "phone": "555-0101"
}
```

### 2. Admin Creates Department
```json
POST /api/departments
Authorization: Bearer <ADMIN_TOKEN>
{
  "name": "Cardiology",
  "description": "Heart and cardiovascular care",
  "location": "Building A, Floor 2"
}
```

### 3. Admin Creates Doctor
```json
POST /api/doctors
Authorization: Bearer <ADMIN_TOKEN>
{
  "name": "Dr. John Smith",
  "email": "dr.smith@hospital.local",
  "password": "doctorPassword123",
  "phone": "555-0202",
  "department": "<DEPARTMENT_ID>",
  "specialization": "Interventional Cardiology",
  "qualification": "MD, FACC",
  "experienceYears": 10,
  "consultationFee": 150,
  "availableDays": ["Monday", "Wednesday", "Friday"],
  "availableSlots": ["09:00", "10:00", "11:00", "14:00"]
}
```

### 4. Patient Books Appointment
```json
POST /api/appointments
Authorization: Bearer <PATIENT_TOKEN>
{
  "doctor": "<DOCTOR_ID>",
  "appointmentDate": "2026-12-30",
  "timeSlot": "10:00",
  "reason": "Routine cardiac checkup"
}
```
