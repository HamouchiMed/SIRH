const fs = require("fs/promises");
const path = require("path");
const express = require("express");
const cors = require("cors");
const mysql = require("mysql2/promise");
require("dotenv").config();

const PORT = Number(process.env.APP_PORT || 3002);
const DB_HOST = process.env.DB_HOST || "localhost";
const DB_PORT = Number(process.env.DB_PORT || 3306);
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "";
const DB_NAME = process.env.DB_NAME || "SIRHDB";

let pool;

function firstLastFromFullName(fullName = "") {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { firstName: "Unknown", lastName: "User" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "User" };
  return {
    firstName: parts.slice(0, -1).join(" "),
    lastName: parts[parts.length - 1],
  };
}

async function getOrCreateDepartmentId(name) {
  if (!name) return null;
  const trimmed = String(name).trim();
  if (!trimmed) return null;
  await pool.query(
    "INSERT INTO departments (name) VALUES (?) ON DUPLICATE KEY UPDATE name = VALUES(name)",
    [trimmed]
  );
  const [rows] = await pool.query("SELECT id FROM departments WHERE name = ? LIMIT 1", [
    trimmed,
  ]);
  return rows.length ? rows[0].id : null;
}

async function getOrCreateEmployeeByName(fullName, departmentName) {
  const { firstName, lastName } = firstLastFromFullName(fullName);
  const [existing] = await pool.query(
    `SELECT e.id
     FROM employees e
     WHERE e.first_name = ? AND e.last_name = ?
     LIMIT 1`,
    [firstName, lastName]
  );
  if (existing.length) return existing[0].id;

  const departmentId = await getOrCreateDepartmentId(departmentName);
  const email = `${firstName}.${lastName}.${Date.now()}@local.sirh`
    .toLowerCase()
    .replace(/\s+/g, "");
  const [result] = await pool.query(
    `INSERT INTO employees
      (first_name, last_name, email, department_id, position_title, contract_type, status, hire_date, base_salary)
     VALUES (?, ?, ?, ?, 'Employee', 'Permanent', 'Active', CURDATE(), 0)`,
    [firstName, lastName, email, departmentId]
  );
  return result.insertId;
}

function todayDateIso() {
  return new Date().toISOString().slice(0, 10);
}

async function bootstrapDatabase() {
  const adminConn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    multipleStatements: true,
  });

  await adminConn.query(
    `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
  );
  await adminConn.end();

  pool = mysql.createPool({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    multipleStatements: true,
  });

  const sqlFile = path.join(__dirname, "database", "sirhdb.sql");
  const sql = await fs.readFile(sqlFile, "utf8");
  await pool.query(sql);
}

async function start() {
  await bootstrapDatabase();

  const app = express();
  app.use(cors());
  app.use(express.json());

  const frontendDir = path.join(__dirname, "..", "frontend");
  app.use(express.static(frontendDir));

  app.get("/api/health", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok", db: DB_NAME, host: DB_HOST, port: DB_PORT, apiVersion: "db-write-v2" });
    } catch (error) {
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  app.get("/api/employees", async (_req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT e.id, e.first_name, e.last_name, e.email, e.position_title, e.status,
                d.name AS department
         FROM employees e
         LEFT JOIN departments d ON d.id = e.department_id
         ORDER BY e.id DESC`
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/departments", async (_req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT d.id, d.name, d.manager_name, d.created_at,
                COUNT(e.id) AS employees_count
         FROM departments d
         LEFT JOIN employees e ON e.department_id = d.id
         GROUP BY d.id, d.name, d.manager_name, d.created_at
         ORDER BY d.id DESC`
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/attendance", async (req, res) => {
    try {
      const date = req.query.date || todayDateIso();
      const [rows] = await pool.query(
        `SELECT ar.id, ar.attendance_date, ar.check_in, ar.check_out, ar.status,
                e.id AS employee_id,
                CONCAT(e.first_name, ' ', e.last_name) AS employee_name,
                d.name AS department
         FROM attendance_records ar
         JOIN employees e ON e.id = ar.employee_id
         LEFT JOIN departments d ON d.id = e.department_id
         WHERE ar.attendance_date = ?
         ORDER BY ar.id DESC`,
        [date]
      );
      res.json(
        rows.map((r) => ({
          id: r.id,
          employeeId: r.employee_id,
          date: r.attendance_date,
          checkIn: r.check_in ? String(r.check_in).slice(0, 5) : "-",
          checkOut: r.check_out ? String(r.check_out).slice(0, 5) : "-",
          status: r.status,
          name: r.employee_name,
          department: r.department || "N/A",
        }))
      );
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/attendance/:employeeId/history", async (req, res) => {
    try {
      const employeeId = Number(req.params.employeeId);
      if (!employeeId) return res.status(400).json({ message: "valid employeeId required" });
      const [rows] = await pool.query(
        `SELECT attendance_date, check_in, check_out, status
         FROM attendance_records
         WHERE employee_id = ?
         ORDER BY attendance_date DESC
         LIMIT 30`,
        [employeeId]
      );
      res.json(
        rows.map((r) => ({
          date: r.attendance_date,
          checkIn: r.check_in ? String(r.check_in).slice(0, 5) : "-",
          checkOut: r.check_out ? String(r.check_out).slice(0, 5) : "-",
          status: r.status,
        }))
      );
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/attendance/weekly-overview", async (_req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT DAYNAME(attendance_date) AS day_name,
                SUM(CASE WHEN status IN ('Present','Late','Remote') THEN 1 ELSE 0 END) AS presentish,
                COUNT(*) AS total
         FROM attendance_records
         WHERE attendance_date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
         GROUP BY attendance_date
         ORDER BY attendance_date ASC`
      );
      const dayMap = { Monday: "Mon", Tuesday: "Tue", Wednesday: "Wed", Thursday: "Thu", Friday: "Fri" };
      const payload = rows
        .map((r) => ({
          label: dayMap[r.day_name] || String(r.day_name || "").slice(0, 3),
          value: Number(r.total) ? Math.round((Number(r.presentish) / Number(r.total)) * 100) : 0,
        }))
        .slice(-5);
      res.json(payload);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/attendance/check-in", async (req, res) => {
    try {
      const { employeeName, department, status } = req.body || {};
      const employeeId = await getOrCreateEmployeeByName(employeeName || "Mohamed Alami", department || "HR");
      const date = todayDateIso();
      await pool.query(
        `INSERT INTO attendance_records (employee_id, attendance_date, check_in, status)
         VALUES (?, ?, CURRENT_TIME(), ?)
         ON DUPLICATE KEY UPDATE
           check_in = COALESCE(check_in, VALUES(check_in)),
           status = VALUES(status)`,
        [employeeId, date, status || "Present"]
      );
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/attendance/check-out", async (req, res) => {
    try {
      const { employeeName, department } = req.body || {};
      const employeeId = await getOrCreateEmployeeByName(employeeName || "Mohamed Alami", department || "HR");
      const date = todayDateIso();
      await pool.query(
        `INSERT INTO attendance_records (employee_id, attendance_date, check_out, status)
         VALUES (?, ?, CURRENT_TIME(), 'Present')
         ON DUPLICATE KEY UPDATE check_out = VALUES(check_out)`,
        [employeeId, date]
      );
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/leave-requests", async (_req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT lr.id,
                CONCAT(e.first_name, ' ', e.last_name) AS employee_name,
                d.name AS department,
                lr.leave_type,
                lr.start_date,
                lr.end_date,
                lr.duration_days,
                lr.status,
                lr.reason,
                lr.approval_note,
                lr.attachment_name
         FROM leave_requests lr
         JOIN employees e ON e.id = lr.employee_id
         LEFT JOIN departments d ON d.id = e.department_id
         ORDER BY lr.id DESC`
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/employees", async (req, res) => {
    try {
      const {
        firstName,
        lastName,
        email,
        phone,
        department,
        position,
        salary,
        hireDate,
        contractType,
        status,
      } = req.body || {};

      if (!firstName || !lastName || !email) {
        return res.status(400).json({ message: "firstName, lastName and email are required" });
      }

      const departmentId = await getOrCreateDepartmentId(department);
      const [result] = await pool.query(
        `INSERT INTO employees
          (first_name, last_name, email, phone, department_id, position_title, contract_type, status, hire_date, base_salary)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           phone = VALUES(phone),
           department_id = VALUES(department_id),
           position_title = VALUES(position_title),
           contract_type = VALUES(contract_type),
           status = VALUES(status),
           hire_date = VALUES(hire_date),
           base_salary = VALUES(base_salary)`,
        [
          firstName,
          lastName,
          email,
          phone || null,
          departmentId,
          position || null,
          contractType || "Permanent",
          status || "Active",
          hireDate || null,
          Number(salary || 0),
        ]
      );
      res.json({ ok: true, id: result.insertId || null });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/departments", async (req, res) => {
    try {
      const { name, managerName, description, creationDate } = req.body || {};
      if (!name) return res.status(400).json({ message: "name is required" });
      const [result] = await pool.query(
        `INSERT INTO departments (name, manager_name, created_at)
         VALUES (?, ?, COALESCE(?, CURRENT_TIMESTAMP))
         ON DUPLICATE KEY UPDATE manager_name = VALUES(manager_name)`,
        [name, managerName || null, creationDate || null]
      );
      await pool.query(
        `INSERT INTO system_events (event_type, payload_json)
         VALUES ('department_saved', JSON_OBJECT('name', ?, 'description', ?))`,
        [name, description || ""]
      );
      res.json({ ok: true, id: result.insertId || null });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/leave-requests", async (req, res) => {
    try {
      const { employeeName, department, leaveType, startDate, endDate, reason, status, attachmentName } =
        req.body || {};
      if (!employeeName || !leaveType || !startDate || !endDate) {
        return res.status(400).json({ message: "employeeName, leaveType, startDate, endDate are required" });
      }

      const employeeId = await getOrCreateEmployeeByName(employeeName, department);
      const start = new Date(startDate);
      const end = new Date(endDate);
      const durationDays = Math.max(
        1,
        Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1
      );

      const [result] = await pool.query(
        `INSERT INTO leave_requests
          (employee_id, leave_type, start_date, end_date, duration_days, reason, status, attachment_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          employeeId,
          leaveType,
          startDate,
          endDate,
          durationDays,
          reason || "",
          status || "Pending",
          attachmentName || null,
        ]
      );
      res.json({ ok: true, id: result.insertId });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.patch("/api/leave-requests/:id/status", async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { status, note } = req.body || {};
      if (!id || !status) return res.status(400).json({ message: "id and status are required" });
      await pool.query(`UPDATE leave_requests SET status = ?, approval_note = ? WHERE id = ?`, [
        status,
        note || null,
        id,
      ]);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/reports", async (_req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT id, report_name, report_type, department_scope, generated_date, created_by, status
         FROM reports
         ORDER BY id DESC`
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/reports", async (req, res) => {
    try {
      const { reportName, reportType, department, createdBy, status } = req.body || {};
      if (!reportName || !reportType) {
        return res.status(400).json({ message: "reportName and reportType are required" });
      }
      const [result] = await pool.query(
        `INSERT INTO reports
          (report_name, report_type, department_scope, generated_date, created_by, status)
         VALUES (?, ?, ?, CURDATE(), ?, ?)`,
        [reportName, reportType, department || "All Departments", createdBy || "HR Admin", status || "Processing"]
      );
      res.json({ ok: true, id: result.insertId });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.delete("/api/reports/:id", async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!id) return res.status(400).json({ message: "valid id required" });
      await pool.query(`DELETE FROM reports WHERE id = ?`, [id]);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/payroll-records", async (_req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT pr.id,
                CONCAT(e.first_name, ' ', e.last_name) AS employee_name,
                d.name AS department,
                e.position_title,
                e.contract_type,
                pr.payroll_month,
                pr.base_salary,
                pr.bonuses,
                pr.deductions,
                pr.net_salary,
                pr.payment_date,
                pr.payment_status
         FROM payroll_records pr
         JOIN employees e ON e.id = pr.employee_id
         LEFT JOIN departments d ON d.id = e.department_id
         ORDER BY pr.id DESC`
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/payroll-batches", async (req, res) => {
    try {
      const { payrollMonth, department, employeeGroup, baseSalarySource, bonusRules, deductionRules, paymentDate } =
        req.body || {};
      if (!payrollMonth || !department || !paymentDate) {
        return res.status(400).json({ message: "payrollMonth, department, paymentDate are required" });
      }
      const [result] = await pool.query(
        `INSERT INTO payroll_batches
          (payroll_month, department_scope, employee_group, base_salary_source, bonus_rules, deduction_rules, payment_date)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          payrollMonth,
          department,
          employeeGroup || "All",
          baseSalarySource || "Default",
          bonusRules || "",
          deductionRules || "",
          paymentDate,
        ]
      );
      await pool.query(
        `INSERT INTO payroll_records
          (employee_id, payroll_month, base_salary, bonuses, deductions, net_salary, payment_date, payment_status)
         SELECT e.id, ?, e.base_salary, 0, 0, e.base_salary, ?, 'Processing'
         FROM employees e
         LEFT JOIN departments d ON d.id = e.department_id
         WHERE (? = 'All Departments' OR d.name = ?)
         ON DUPLICATE KEY UPDATE
          base_salary = VALUES(base_salary),
          bonuses = VALUES(bonuses),
          deductions = VALUES(deductions),
          net_salary = VALUES(net_salary),
          payment_date = VALUES(payment_date),
          payment_status = VALUES(payment_status)`,
        [payrollMonth, paymentDate, department, department]
      );
      res.json({ ok: true, id: result.insertId });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.patch("/api/payroll-records/:id/status", async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body || {};
      if (!id || !status) return res.status(400).json({ message: "id and status are required" });
      await pool.query(`UPDATE payroll_records SET payment_status = ? WHERE id = ?`, [status, id]);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/settings-events", async (req, res) => {
    try {
      const limit = Math.max(1, Math.min(100, Number(req.query.limit || 10)));
      const [rows] = await pool.query(
        `SELECT event_type, payload_json, created_at
         FROM system_events
         ORDER BY id DESC
         LIMIT ?`,
        [limit]
      );
      res.json(rows);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/settings-data", async (_req, res) => {
    try {
      const [rows] = await pool.query(`SELECT setting_key, setting_value FROM system_settings`);
      const out = {};
      rows.forEach((r) => {
        try {
          out[r.setting_key] = JSON.parse(r.setting_value);
        } catch (_e) {
          out[r.setting_key] = r.setting_value;
        }
      });
      res.json(out);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.put("/api/settings-data/:key", async (req, res) => {
    try {
      const key = String(req.params.key || "").trim();
      if (!key) return res.status(400).json({ message: "key required" });
      const payload = req.body || {};
      await pool.query(
        `INSERT INTO system_settings (setting_key, setting_value)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = CURRENT_TIMESTAMP`,
        [key, JSON.stringify(payload)]
      );
      await pool.query(
        `INSERT INTO system_events (event_type, payload_json)
         VALUES ('settings_saved', JSON_OBJECT('section', ?, 'action', 'save', 'at', NOW()))`,
        [key]
      );
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/settings-events", async (req, res) => {
    try {
      const { section, action } = req.body || {};
      await pool.query(
        `INSERT INTO system_events (event_type, payload_json)
         VALUES ('settings_saved', JSON_OBJECT('section', ?, 'action', ?, 'at', NOW()))`,
        [section || "unknown", action || "save"]
      );
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/dashboard/summary", async (_req, res) => {
    try {
      const [[employees]] = await pool.query(`SELECT COUNT(*) AS total FROM employees`);
      const [[onLeave]] = await pool.query(`SELECT COUNT(*) AS total FROM employees WHERE status = 'On Leave'`);
      const [[pendingLeaves]] = await pool.query(
        `SELECT COUNT(*) AS total FROM leave_requests WHERE status = 'Pending'`
      );
      const [[absentToday]] = await pool.query(
        `SELECT COUNT(*) AS total FROM attendance_records WHERE attendance_date = CURDATE() AND status = 'Absent'`
      );
      const [[todayAttendance]] = await pool.query(
        `SELECT
           SUM(CASE WHEN status IN ('Present','Late','Remote') THEN 1 ELSE 0 END) AS presentish,
           COUNT(*) AS total
         FROM attendance_records
         WHERE attendance_date = CURDATE()`
      );
      const [recentEmployees] = await pool.query(
        `SELECT CONCAT(e.first_name, ' ', e.last_name) AS name, d.name AS department, e.position_title
         FROM employees e
         LEFT JOIN departments d ON d.id = e.department_id
         ORDER BY e.id DESC
         LIMIT 5`
      );
      const [deptRows] = await pool.query(
        `SELECT d.name, COUNT(e.id) AS total
         FROM departments d
         LEFT JOIN employees e ON e.department_id = d.id
         GROUP BY d.id, d.name
         ORDER BY total DESC`
      );
      const [leaveBreakdown] = await pool.query(
        `SELECT status, COUNT(*) AS total
         FROM leave_requests
         GROUP BY status`
      );

      const attendancePercent = todayAttendance.total
        ? Math.round((todayAttendance.presentish / todayAttendance.total) * 100)
        : 0;

      res.json({
        cards: {
          totalEmployees: Number(employees.total || 0),
          employeesOnLeave: Number(onLeave.total || 0),
          attendanceTodayPercent: attendancePercent,
          pendingLeaveRequests: Number(pendingLeaves.total || 0),
        },
        today: {
          absent: Number(absentToday.total || 0),
          pendingLeaves: Number(pendingLeaves.total || 0),
          newEmployees: 1,
          meetings: 2,
        },
        recentEmployees,
        departmentDistribution: deptRows,
        leaveBreakdown,
      });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  });

  app.listen(PORT, () => {
    console.log(`SIRH server running on http://localhost:${PORT}`);
  });
}

start().catch((error) => {
  console.error(
    "Failed to start server:",
    error?.message || "(no message)",
    "code=",
    error?.code || "unknown"
  );
  process.exit(1);
});
