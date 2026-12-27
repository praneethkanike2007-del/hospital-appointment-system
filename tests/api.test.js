const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

// Configure isolated test environment before loading app
process.env.NODE_ENV = "test";
process.env.MONGO_URI = "mongodb://127.0.0.1:27017/hospital_appointment_system_test";
process.env.JWT_SECRET = "test_jwt_secret_for_integration_tests";
process.env.JWT_EXPIRES_IN = "1d";
process.env.ADMIN_NAME = "Test Admin";
process.env.ADMIN_EMAIL = "admin.test@hospital.local";
process.env.ADMIN_PASSWORD = "AdminPassword123!";

const connectDB = require("../config/db");
const { app, ensureAdminAccount } = require("../server");
const User = require("../models/User");
const Department = require("../models/Department");
const Doctor = require("../models/Doctor");
const Appointment = require("../models/Appointment");

let server;
let baseUrl;

const request = async (path, { method = "GET", body, token } = {}) => {
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await response.json();
  return { status: response.status, data };
};

const getFutureWeekdayDateString = (targetDayIndex, minDaysAhead = 2) => {
  const d = new Date();
  d.setDate(d.getDate() + minDaysAhead);
  while (d.getDay() !== targetDayIndex) {
    d.setDate(d.getDate() + 1);
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

test.before(async () => {
  await connectDB();
  await mongoose.connection.dropDatabase();
  await Promise.all([
    User.syncIndexes(),
    Department.syncIndexes(),
    Doctor.syncIndexes(),
    Appointment.syncIndexes(),
  ]);
  await ensureAdminAccount();

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});

test("Hospital Appointment Management System End-to-End API", async (t) => {
  let adminToken;
  let patient1Token;
  let patient2Token;
  let doctor1Token;
  let doctor2Token;

  let cardiologyDeptId;
  let neurologyDeptId;
  let doctor1Id;
  let doctor2Id;
  let appointment1Id;
  let appointment2Id;

  await t.test("1. Welcome and Health-check endpoints return 200", async () => {
    const rootRes = await request("/");
    assert.equal(rootRes.status, 200);
    assert.equal(rootRes.data.success, true);

    const healthRes = await request("/api/health");
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.data.success, true);
    assert.equal(healthRes.data.database, "connected");
  });

  await t.test("2. Public registration creates ONLY PATIENT, hashes password, and omits hash", async () => {
    const res = await request("/api/auth/register", {
      method: "POST",
      body: {
        name: "Alice Patient",
        email: "alice@example.com",
        password: "Password123!",
        phone: "555-0101",
        role: "ADMIN", // Should be ignored!
      },
    });

    assert.equal(res.status, 201);
    assert.equal(res.data.success, true);
    assert.equal(res.data.data.user.role, "PATIENT");
    assert.equal(res.data.data.user.password, undefined);
    assert.ok(res.data.data.token);
    patient1Token = res.data.data.token;

    // Verify password is actually hashed in MongoDB
    const dbUser = await User.findOne({ email: "alice@example.com" }).select("+password");
    assert.ok(dbUser.password);
    assert.notEqual(dbUser.password, "Password123!");
    assert.ok(dbUser.password.startsWith("$2"));

    // Duplicate email rejected with 409
    const dupRes = await request("/api/auth/register", {
      method: "POST",
      body: {
        name: "Alice Clone",
        email: "ALICE@example.com",
        password: "Password123!",
      },
    });
    assert.equal(dupRes.status, 409);

    // Register second patient
    const p2Res = await request("/api/auth/register", {
      method: "POST",
      body: {
        name: "Bob Patient",
        email: "bob@example.com",
        password: "Password123!",
      },
    });
    assert.equal(p2Res.status, 201);
    patient2Token = p2Res.data.data.token;
  });

  await t.test("3. Common login works for Admin & Patient and enforces 401 on invalid auth", async () => {
    const badLogin = await request("/api/auth/login", {
      method: "POST",
      body: { email: "alice@example.com", password: "WrongPassword" },
    });
    assert.equal(badLogin.status, 401);

    const adminLogin = await request("/api/auth/login", {
      method: "POST",
      body: {
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
      },
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.data.data.user.role, "ADMIN");
    assert.equal(adminLogin.data.data.user.password, undefined);
    adminToken = adminLogin.data.data.token;

    // Protected route without token -> 401
    const unauthMe = await request("/api/auth/me");
    assert.equal(unauthMe.status, 401);

    // Protected route with valid token -> 200
    const authMe = await request("/api/auth/me", { token: patient1Token });
    assert.equal(authMe.status, 200);
    assert.equal(authMe.data.data.user.email, "alice@example.com");
  });

  await t.test("4. Department CRUD with Admin authorization & duplicate prevention", async () => {
    // Unauthenticated -> 401
    const unauthCreate = await request("/api/departments", {
      method: "POST",
      body: { name: "Cardiology" },
    });
    assert.equal(unauthCreate.status, 401);

    // Patient -> 403
    const patientCreate = await request("/api/departments", {
      method: "POST",
      token: patient1Token,
      body: { name: "Cardiology" },
    });
    assert.equal(patientCreate.status, 403);

    // Admin creates Cardiology & Neurology
    const dept1 = await request("/api/departments", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Cardiology",
        description: "Heart care",
        location: "Floor 2",
      },
    });
    assert.equal(dept1.status, 201);
    cardiologyDeptId = dept1.data.data._id;

    // Duplicate case-insensitive -> 409
    const dupDept = await request("/api/departments", {
      method: "POST",
      token: adminToken,
      body: { name: "cardiology" },
    });
    assert.equal(dupDept.status, 409);

    const dept2 = await request("/api/departments", {
      method: "POST",
      token: adminToken,
      body: { name: "Neurology", description: "Brain & nerves" },
    });
    assert.equal(dept2.status, 201);
    neurologyDeptId = dept2.data.data._id;

    // Public list, getById & update
    const listRes = await request("/api/departments");
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.count, 2);

    const getDeptRes = await request(`/api/departments/${cardiologyDeptId}`);
    assert.equal(getDeptRes.status, 200);
    assert.equal(getDeptRes.data.data.department.name, "Cardiology");

    const updateRes = await request(`/api/departments/${neurologyDeptId}`, {
      method: "PUT",
      token: adminToken,
      body: { location: "Floor 3" },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.data.location, "Floor 3");
  });

  await t.test("5. Doctor CRUD, Doctor login, and /api/doctors/me", async () => {
    // Patient cannot create doctor -> 403
    const forbiddenDoc = await request("/api/doctors", {
      method: "POST",
      token: patient1Token,
      body: {
        name: "Dr. Fake",
        email: "fake@hospital.local",
        password: "Password123!",
        department: cardiologyDeptId,
        specialization: "Cardiology",
      },
    });
    assert.equal(forbiddenDoc.status, 403);

    // Admin creates Doctor 1 (available Mondays & Wednesdays)
    const doc1Res = await request("/api/doctors", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Dr. Sarah Heart",
        email: "sarah.heart@hospital.local",
        password: "DoctorPass123!",
        phone: "555-0301",
        department: cardiologyDeptId,
        specialization: "Cardiologist",
        qualification: "MD, FACC",
        experienceYears: 12,
        consultationFee: 200,
        availableDays: ["Monday", "Wednesday"],
        availableSlots: ["09:00", "10:00", "11:00"],
      },
    });
    assert.equal(doc1Res.status, 201);
    assert.equal(doc1Res.data.data.user.role, "DOCTOR");
    assert.equal(doc1Res.data.data.user.password, undefined);
    doctor1Id = doc1Res.data.data._id;

    // Admin creates Doctor 2
    const doc2Res = await request("/api/doctors", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Dr. Alan Brain",
        email: "alan.brain@hospital.local",
        password: "DoctorPass123!",
        department: neurologyDeptId,
        specialization: "Neurologist",
      },
    });
    assert.equal(doc2Res.status, 201);
    doctor2Id = doc2Res.data.data._id;

    // Department with assigned doctor cannot be deleted -> 409
    const delDeptBlocked = await request(`/api/departments/${cardiologyDeptId}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(delDeptBlocked.status, 409);

    // Doctor login
    const doc1Login = await request("/api/auth/login", {
      method: "POST",
      body: { email: "sarah.heart@hospital.local", password: "DoctorPass123!" },
    });
    assert.equal(doc1Login.status, 200);
    assert.equal(doc1Login.data.data.user.role, "DOCTOR");
    doctor1Token = doc1Login.data.data.token;

    const doc2Login = await request("/api/auth/login", {
      method: "POST",
      body: { email: "alan.brain@hospital.local", password: "DoctorPass123!" },
    });
    assert.equal(doc2Login.status, 200);
    doctor2Token = doc2Login.data.data.token;

    // Doctor views own profile
    const meRes = await request("/api/doctors/me", { token: doctor1Token });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.data._id, doctor1Id);

    // Patient denied on /api/doctors/me -> 403
    const patientMeRes = await request("/api/doctors/me", { token: patient1Token });
    assert.equal(patientMeRes.status, 403);

    // Public list, getById & filter by department
    const listDocs = await request(`/api/doctors?department=${cardiologyDeptId}`);
    assert.equal(listDocs.status, 200);
    assert.equal(listDocs.data.count, 1);

    const getDocRes = await request(`/api/doctors/${doctor1Id}`);
    assert.equal(getDocRes.status, 200);
    assert.equal(getDocRes.data.data.specialization, "Cardiologist");

    // Admin updates doctor profile
    const updateDocRes = await request(`/api/doctors/${doctor1Id}`, {
      method: "PUT",
      token: adminToken,
      body: { consultationFee: 250, bio: "Senior heart specialist" },
    });
    assert.equal(updateDocRes.status, 200);
    assert.equal(updateDocRes.data.data.consultationFee, 250);
    assert.equal(updateDocRes.data.data.bio, "Senior heart specialist");
  });

  await t.test("6. Appointments: booking, validation, conflict prevention, ownership, status updates", async () => {
    const futureMonday = getFutureWeekdayDateString(1, 2); // Monday
    const futureTuesday = getFutureWeekdayDateString(2, 2); // Tuesday

    // Doctor cannot book appointment -> 403
    const docBookRes = await request("/api/appointments", {
      method: "POST",
      token: doctor1Token,
      body: {
        doctor: doctor1Id,
        appointmentDate: futureMonday,
        timeSlot: "09:00",
        reason: "Self check",
      },
    });
    assert.equal(docBookRes.status, 403);

    // Past date rejected -> 400
    const pastDateRes = await request("/api/appointments", {
      method: "POST",
      token: patient1Token,
      body: {
        doctor: doctor1Id,
        appointmentDate: "2020-01-01",
        timeSlot: "09:00",
        reason: "Checkup",
      },
    });
    assert.equal(pastDateRes.status, 400);

    // Unavailable day rejected -> 400
    const wrongDayRes = await request("/api/appointments", {
      method: "POST",
      token: patient1Token,
      body: {
        doctor: doctor1Id,
        appointmentDate: futureTuesday,
        timeSlot: "09:00",
        reason: "Checkup",
      },
    });
    assert.equal(wrongDayRes.status, 400);

    // Unavailable slot rejected -> 400
    const wrongSlotRes = await request("/api/appointments", {
      method: "POST",
      token: patient1Token,
      body: {
        doctor: doctor1Id,
        appointmentDate: futureMonday,
        timeSlot: "15:00",
        reason: "Checkup",
      },
    });
    assert.equal(wrongSlotRes.status, 400);

    // Patient 1 books valid appointment
    const book1 = await request("/api/appointments", {
      method: "POST",
      token: patient1Token,
      body: {
        doctor: doctor1Id,
        appointmentDate: futureMonday,
        timeSlot: "09:00",
        reason: "Chest tightness checkup",
      },
    });
    assert.equal(book1.status, 201);
    assert.equal(book1.data.data.status, "PENDING");
    appointment1Id = book1.data.data._id;

    // Patient 2 tries to book exact same doctor + date + timeSlot -> 409 Conflict
    const conflictRes = await request("/api/appointments", {
      method: "POST",
      token: patient2Token,
      body: {
        doctor: doctor1Id,
        appointmentDate: futureMonday,
        timeSlot: "09:00",
        reason: "Double booking test",
      },
    });
    assert.equal(conflictRes.status, 409);

    // Patient 2 books a different slot -> 201
    const book2 = await request("/api/appointments", {
      method: "POST",
      token: patient2Token,
      body: {
        doctor: doctor1Id,
        appointmentDate: futureMonday,
        timeSlot: "10:00",
        reason: "Blood pressure review",
      },
    });
    assert.equal(book2.status, 201);
    appointment2Id = book2.data.data._id;

    // Patient 1 sees only own appointments (count 1)
    const p1List = await request("/api/appointments", { token: patient1Token });
    assert.equal(p1List.status, 200);
    assert.equal(p1List.data.count, 1);
    assert.equal(p1List.data.data[0]._id, appointment1Id);

    // Patient 2 cannot view or cancel Patient 1's appointment -> 403
    const p2ViewP1 = await request(`/api/appointments/${appointment1Id}`, {
      token: patient2Token,
    });
    assert.equal(p2ViewP1.status, 403);

    const p2CancelP1 = await request(`/api/appointments/${appointment1Id}/cancel`, {
      method: "PATCH",
      token: patient2Token,
    });
    assert.equal(p2CancelP1.status, 403);

    // Doctor 2 cannot view or update Doctor 1's appointment -> 403
    const d2View = await request(`/api/appointments/${appointment1Id}`, {
      token: doctor2Token,
    });
    assert.equal(d2View.status, 403);

    const d2Status = await request(`/api/appointments/${appointment1Id}/status`, {
      method: "PATCH",
      token: doctor2Token,
      body: { status: "CONFIRMED" },
    });
    assert.equal(d2Status.status, 403);

    // Patient cannot update status via /status -> 403
    const p1Status = await request(`/api/appointments/${appointment1Id}/status`, {
      method: "PATCH",
      token: patient1Token,
      body: { status: "CONFIRMED" },
    });
    assert.equal(p1Status.status, 403);

    // Doctor 1 confirms and completes appointment 1
    const d1Confirm = await request(`/api/appointments/${appointment1Id}/status`, {
      method: "PATCH",
      token: doctor1Token,
      body: { status: "CONFIRMED", notes: "Bring prior ECG" },
    });
    assert.equal(d1Confirm.status, 200);
    assert.equal(d1Confirm.data.data.status, "CONFIRMED");

    const d1Complete = await request(`/api/appointments/${appointment1Id}/status`, {
      method: "PATCH",
      token: doctor1Token,
      body: { status: "COMPLETED" },
    });
    assert.equal(d1Complete.status, 200);
    assert.equal(d1Complete.data.data.status, "COMPLETED");

    // Completed appointment cannot be cancelled -> 400
    const cancelCompleted = await request(`/api/appointments/${appointment1Id}/cancel`, {
      method: "PATCH",
      token: patient1Token,
    });
    assert.equal(cancelCompleted.status, 400);

    // Patient 2 cancels appointment 2 -> 200, freeing the 10:00 slot
    const cancelBook2 = await request(`/api/appointments/${appointment2Id}/cancel`, {
      method: "PATCH",
      token: patient2Token,
      body: { cancellationReason: "Rescheduling" },
    });
    assert.equal(cancelBook2.status, 200);
    assert.equal(cancelBook2.data.data.status, "CANCELLED");

    // Patient 1 can now re-book that freed 10:00 slot -> 201
    const rebookFreedSlot = await request("/api/appointments", {
      method: "POST",
      token: patient1Token,
      body: {
        doctor: doctor1Id,
        appointmentDate: futureMonday,
        timeSlot: "10:00",
        reason: "Follow-up visit",
      },
    });
    assert.equal(rebookFreedSlot.status, 201);
    const rebookedId = rebookFreedSlot.data.data._id;

    // Admin sees all 3 appointments
    const adminList = await request("/api/appointments", { token: adminToken });
    assert.equal(adminList.status, 200);
    assert.equal(adminList.data.count, 3);

    // Doctor deletion blocked while active appointment exists -> 409
    const delDocBlocked = await request(`/api/doctors/${doctor1Id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(delDocBlocked.status, 409);

    // Admin cancels the active appointment, then deletes doctor & department
    const adminCancel = await request(`/api/appointments/${rebookedId}/cancel`, {
      method: "PATCH",
      token: adminToken,
      body: { cancellationReason: "Doctor unavailable" },
    });
    assert.equal(adminCancel.status, 200);

    const delDoc1 = await request(`/api/doctors/${doctor1Id}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(delDoc1.status, 200);

    const delDept1 = await request(`/api/departments/${cardiologyDeptId}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(delDept1.status, 200);
  });

  await t.test("7. Centralized error handling for 404 routes and invalid ObjectIds", async () => {
    const notFoundRes = await request("/api/does-not-exist");
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.data.success, false);

    const badIdRes = await request("/api/doctors/invalid-object-id");
    assert.equal(badIdRes.status, 400);
    assert.equal(badIdRes.data.success, false);
  });

  await t.test("8. Admin Patient Management: RBAC, hashing, deactivation, deletion protection", async () => {
    // Unauthenticated & non-admin blocked
    const unauthPatients = await request("/api/patients");
    assert.equal(unauthPatients.status, 401);

    const patientListDenied = await request("/api/patients", { token: patient1Token });
    assert.equal(patientListDenied.status, 403);

    const doctorListDenied = await request("/api/patients", { token: doctor2Token });
    assert.equal(doctorListDenied.status, 403);

    // Admin creates a patient (role forced to PATIENT even if ADMIN supplied)
    const createPatientRes = await request("/api/patients", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Charlie AdminCreated",
        email: "charlie@example.com",
        password: "CharliePassword123!",
        phone: "555-0401",
        role: "ADMIN",
      },
    });
    assert.equal(createPatientRes.status, 201);
    assert.equal(createPatientRes.data.data.role, "PATIENT");
    assert.equal(createPatientRes.data.data.password, undefined);
    const charlieId = createPatientRes.data.data._id;

    // Verify password hashed in DB
    const charlieDb = await User.findById(charlieId).select("+password");
    assert.ok(charlieDb.password);
    assert.notEqual(charlieDb.password, "CharliePassword123!");
    assert.ok(charlieDb.password.startsWith("$2"));

    // Duplicate email rejected -> 409
    const dupPatientRes = await request("/api/patients", {
      method: "POST",
      token: adminToken,
      body: {
        name: "Charlie Dup",
        email: "CHARLIE@example.com",
        password: "CharliePassword123!",
      },
    });
    assert.equal(dupPatientRes.status, 409);

    // Admin lists patients and searches by name
    const listRes = await request("/api/patients?search=Alice", { token: adminToken });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.count, 1);
    const aliceId = listRes.data.data[0]._id;
    assert.ok(listRes.data.data[0].appointmentCount >= 1);

    // Admin views patient details & appointment history
    const detailRes = await request(`/api/patients/${aliceId}`, { token: adminToken });
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.data.data.patient.email, "alice@example.com");
    assert.ok(Array.isArray(detailRes.data.data.appointments));
    assert.ok(detailRes.data.data.appointments.length >= 1);

    // Patient with appointment history CANNOT be deleted -> 409
    const deleteBlockedRes = await request(`/api/patients/${aliceId}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(deleteBlockedRes.status, 409);

    // Admin deactivates Charlie -> login blocked with 401
    const deactivateRes = await request(`/api/patients/${charlieId}`, {
      method: "PUT",
      token: adminToken,
      body: { name: "Charlie Updated", phone: "555-9999", isActive: false },
    });
    assert.equal(deactivateRes.status, 200);
    assert.equal(deactivateRes.data.data.isActive, false);
    assert.equal(deactivateRes.data.data.name, "Charlie Updated");

    const deactivatedLogin = await request("/api/auth/login", {
      method: "POST",
      body: { email: "charlie@example.com", password: "CharliePassword123!" },
    });
    assert.equal(deactivatedLogin.status, 401);

    // Reactivate Charlie -> login succeeds
    const reactivateRes = await request(`/api/patients/${charlieId}`, {
      method: "PUT",
      token: adminToken,
      body: { isActive: true },
    });
    assert.equal(reactivateRes.status, 200);
    assert.equal(reactivateRes.data.data.isActive, true);

    const reactivatedLogin = await request("/api/auth/login", {
      method: "POST",
      body: { email: "charlie@example.com", password: "CharliePassword123!" },
    });
    assert.equal(reactivatedLogin.status, 200);

    // Patient with NO appointment history CAN be safely deleted -> 200
    const deleteOkRes = await request(`/api/patients/${charlieId}`, {
      method: "DELETE",
      token: adminToken,
    });
    assert.equal(deleteOkRes.status, 200);
  });

  await t.test("9. Authenticated Self-Profile Updates: PUT /api/auth/me and PUT /api/doctors/me", async () => {
    // Unauthenticated rejected -> 401
    const unauthUpdate = await request("/api/auth/me", {
      method: "PUT",
      body: { name: "Hacker" },
    });
    assert.equal(unauthUpdate.status, 401);

    // Patient updates own name & phone; role escalation ignored
    const patientUpdate = await request("/api/auth/me", {
      method: "PUT",
      token: patient1Token,
      body: {
        name: "Alice Updated",
        phone: "555-7777",
        role: "ADMIN",
        isActive: false,
      },
    });
    assert.equal(patientUpdate.status, 200);
    assert.equal(patientUpdate.data.data.user.name, "Alice Updated");
    assert.equal(patientUpdate.data.data.user.phone, "555-7777");
    assert.equal(patientUpdate.data.data.user.role, "PATIENT");
    assert.equal(patientUpdate.data.data.user.isActive, true);

    // Patient cannot call PUT /api/doctors/me -> 403
    const patientDocUpdate = await request("/api/doctors/me", {
      method: "PUT",
      token: patient1Token,
      body: { bio: "Not a doctor" },
    });
    assert.equal(patientDocUpdate.status, 403);

    // Doctor 2 updates own permitted profile fields; department/role changes ignored
    const docUpdate = await request("/api/doctors/me", {
      method: "PUT",
      token: doctor2Token,
      body: {
        phone: "555-8888",
        qualification: "MD, PhD Neurology",
        consultationFee: 300,
        availableDays: ["Tuesday", "Thursday"],
        availableSlots: ["09:30", "11:30"],
        bio: "Updated neurologist bio",
        department: cardiologyDeptId, // Should be ignored
        role: "ADMIN", // Should be ignored
      },
    });
    assert.equal(docUpdate.status, 200);
    assert.equal(docUpdate.data.data.qualification, "MD, PhD Neurology");
    assert.equal(docUpdate.data.data.consultationFee, 300);
    assert.deepEqual(docUpdate.data.data.availableDays, ["Tuesday", "Thursday"]);
    assert.equal(docUpdate.data.data.user.phone, "555-8888");
    assert.equal(docUpdate.data.data.user.role, "DOCTOR");
    assert.equal(docUpdate.data.data.department._id, neurologyDeptId);
  });

  await t.test("10. Auth Matrix: Expired/Invalid JWT (401), Cross-Role Access (403), and Session Switching", async () => {
    // Expired token -> 401 on protected routes
    const expiredToken = jwt.sign(
      { id: new mongoose.Types.ObjectId().toString(), role: "ADMIN" },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expiredPatientsRes = await request("/api/patients", { token: expiredToken });
    assert.equal(expiredPatientsRes.status, 401);
    assert.equal(expiredPatientsRes.data.message, "Authentication token has expired");

    // Wrong-secret (stale/invalid) token -> 401
    const wrongSecretToken = jwt.sign(
      { id: new mongoose.Types.ObjectId().toString(), role: "ADMIN" },
      "different_old_jwt_secret"
    );
    const wrongSecretRes = await request("/api/patients", { token: wrongSecretToken });
    assert.equal(wrongSecretRes.status, 401);
    assert.equal(wrongSecretRes.data.message, "Invalid authentication token");

    const wrongSecretCreateDoc = await request("/api/doctors", {
      method: "POST",
      token: wrongSecretToken,
      body: { name: "Dr. Test" },
    });
    assert.equal(wrongSecretCreateDoc.status, 401);

    // Patient cannot access Doctor or Admin routes -> 403 (NOT 401)
    assert.equal((await request("/api/doctors/me", { token: patient1Token })).status, 403);
    assert.equal((await request("/api/patients", { token: patient1Token })).status, 403);
    assert.equal(
      (await request("/api/doctors", { method: "POST", token: patient1Token, body: {} })).status,
      403
    );

    // Doctor cannot access Patient-only or Admin routes -> 403 (NOT 401)
    assert.equal(
      (await request("/api/appointments", { method: "POST", token: doctor2Token, body: {} })).status,
      403
    );
    assert.equal((await request("/api/patients", { token: doctor2Token })).status, 403);
    assert.equal(
      (await request("/api/departments", { method: "POST", token: doctor2Token, body: {} })).status,
      403
    );

    // Admin cannot access Patient-only or Doctor-only routes -> 403 (NOT 401)
    assert.equal(
      (await request("/api/appointments", { method: "POST", token: adminToken, body: {} })).status,
      403
    );
    assert.equal((await request("/api/doctors/me", { token: adminToken })).status, 403);
    assert.equal(
      (await request("/api/doctors/me", { method: "PUT", token: adminToken, body: {} })).status,
      403
    );

    // Session switching across accounts via /api/auth/me returns exact matching identity & role
    const mePatient = await request("/api/auth/me", { token: patient1Token });
    assert.equal(mePatient.status, 200);
    assert.equal(mePatient.data.data.user.role, "PATIENT");

    const meDoctor = await request("/api/auth/me", { token: doctor2Token });
    assert.equal(meDoctor.status, 200);
    assert.equal(meDoctor.data.data.user.role, "DOCTOR");
    assert.ok(meDoctor.data.data.doctorProfile);

    const meAdmin = await request("/api/auth/me", { token: adminToken });
    assert.equal(meAdmin.status, 200);
    assert.equal(meAdmin.data.data.user.role, "ADMIN");
  });
});
