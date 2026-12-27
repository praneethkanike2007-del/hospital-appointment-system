import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Navbar } from "./components/Navbar";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import { AdminAppointmentsPage } from "./pages/AdminAppointmentsPage";
import { AdminDashboard } from "./pages/AdminDashboard";
import { AdminDepartmentsPage } from "./pages/AdminDepartmentsPage";
import { AdminDoctorsPage } from "./pages/AdminDoctorsPage";
import { AdminPatientsPage } from "./pages/AdminPatientsPage";
import { DoctorAppointmentsPage } from "./pages/DoctorAppointmentsPage";
import { DoctorDashboard } from "./pages/DoctorDashboard";
import { DoctorProfilePage } from "./pages/DoctorProfilePage";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { PatientAppointmentsPage } from "./pages/PatientAppointmentsPage";
import { PatientDashboard } from "./pages/PatientDashboard";
import { PatientDoctorsPage } from "./pages/PatientDoctorsPage";
import { PatientProfilePage } from "./pages/PatientProfilePage";
import { RegisterPage } from "./pages/RegisterPage";

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="app-shell">
          <Navbar />
          <main className="app-main">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              <Route
                path="/patient"
                element={
                  <ProtectedRoute allowedRoles={["PATIENT"]}>
                    <PatientDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/doctors"
                element={
                  <ProtectedRoute allowedRoles={["PATIENT"]}>
                    <PatientDoctorsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/appointments"
                element={
                  <ProtectedRoute allowedRoles={["PATIENT"]}>
                    <PatientAppointmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/profile"
                element={
                  <ProtectedRoute allowedRoles={["PATIENT"]}>
                    <PatientProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor"
                element={
                  <ProtectedRoute allowedRoles={["DOCTOR"]}>
                    <DoctorDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor/appointments"
                element={
                  <ProtectedRoute allowedRoles={["DOCTOR"]}>
                    <DoctorAppointmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor/profile"
                element={
                  <ProtectedRoute allowedRoles={["DOCTOR"]}>
                    <DoctorProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/doctors"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <AdminDoctorsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/departments"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <AdminDepartmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/patients"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <AdminPatientsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/appointments"
                element={
                  <ProtectedRoute allowedRoles={["ADMIN"]}>
                    <AdminAppointmentsPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <footer className="footer">
            <div className="container footer-inner">
              <span>MedCare Hospital Appointment Management System</span>
              <span className="muted">Role-secured REST API + React TypeScript Client</span>
            </div>
          </footer>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
