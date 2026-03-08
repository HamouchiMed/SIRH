CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  manager_name VARCHAR(120) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  role ENUM('hr_admin', 'manager', 'employee') NOT NULL DEFAULT 'employee',
  password_hash VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS employees (
  id INT AUTO_INCREMENT PRIMARY KEY,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(40) DEFAULT NULL,
  department_id INT DEFAULT NULL,
  position_title VARCHAR(120) DEFAULT NULL,
  contract_type ENUM('Permanent','Temporary','Internship','Freelance') DEFAULT 'Permanent',
  status ENUM('Active','On Leave','Inactive') DEFAULT 'Active',
  hire_date DATE DEFAULT NULL,
  base_salary DECIMAL(12,2) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_employee_department FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  attendance_date DATE NOT NULL,
  check_in TIME DEFAULT NULL,
  check_out TIME DEFAULT NULL,
  status ENUM('Present','Absent','Late','Remote') NOT NULL DEFAULT 'Present',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_attendance (employee_id, attendance_date),
  CONSTRAINT fk_attendance_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  leave_type ENUM('Annual Leave','Sick Leave','Maternity Leave','Unpaid Leave','Remote Leave','Other') NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  duration_days INT NOT NULL DEFAULT 1,
  reason TEXT,
  status ENUM('Pending','Approved','Rejected','Cancelled') NOT NULL DEFAULT 'Pending',
  approval_note TEXT,
  attachment_name VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_leave_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
);

CREATE TABLE IF NOT EXISTS payroll_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  payroll_month CHAR(7) NOT NULL,
  base_salary DECIMAL(12,2) NOT NULL DEFAULT 0,
  bonuses DECIMAL(12,2) NOT NULL DEFAULT 0,
  deductions DECIMAL(12,2) NOT NULL DEFAULT 0,
  net_salary DECIMAL(12,2) NOT NULL DEFAULT 0,
  payment_date DATE DEFAULT NULL,
  payment_status ENUM('Paid','Pending','Processing','Failed') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_payroll_month_employee (employee_id, payroll_month),
  CONSTRAINT fk_payroll_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
);

CREATE TABLE IF NOT EXISTS reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  report_name VARCHAR(180) NOT NULL,
  report_type ENUM('Employee Report','Attendance Report','Leave Report','Payroll Report','Department Report','Custom Report') NOT NULL,
  department_scope VARCHAR(120) DEFAULT 'All Departments',
  generated_date DATE DEFAULT NULL,
  created_by VARCHAR(120) DEFAULT 'HR Admin',
  status ENUM('Ready','Processing','Scheduled','Failed') NOT NULL DEFAULT 'Processing',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payroll_batches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  payroll_month CHAR(7) NOT NULL,
  department_scope VARCHAR(120) NOT NULL,
  employee_group VARCHAR(120) DEFAULT 'All',
  base_salary_source VARCHAR(180) DEFAULT 'Default',
  bonus_rules TEXT,
  deduction_rules TEXT,
  payment_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS system_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  event_type VARCHAR(120) NOT NULL,
  payload_json JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS system_settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  setting_key VARCHAR(120) NOT NULL UNIQUE,
  setting_value JSON NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT INTO departments (name, manager_name) VALUES
  ('HR', 'Sara Ali'),
  ('IT', 'Ahmed Omar'),
  ('Finance', 'Lina Karim'),
  ('Operations', 'Imane Rami'),
  ('Sales', 'Yassine Ben')
ON DUPLICATE KEY UPDATE manager_name = VALUES(manager_name);

INSERT INTO users (full_name, email, role) VALUES
  ('Mohamed Alami', 'mohamed@company.com', 'hr_admin'),
  ('Sara Ali', 'sara@company.com', 'manager')
ON DUPLICATE KEY UPDATE role = VALUES(role);

INSERT INTO employees (first_name, last_name, email, phone, department_id, position_title, contract_type, status, hire_date, base_salary)
SELECT 'Sara', 'Ali', 'sara.ali@company.com', '+212600111111', d.id, 'Manager', 'Permanent', 'Active', '2023-01-12', 3500
FROM departments d WHERE d.name='HR'
ON DUPLICATE KEY UPDATE position_title=VALUES(position_title), status=VALUES(status), base_salary=VALUES(base_salary);

INSERT INTO employees (first_name, last_name, email, phone, department_id, position_title, contract_type, status, hire_date, base_salary)
SELECT 'Ahmed', 'Omar', 'ahmed.omar@company.com', '+212600222222', d.id, 'Developer', 'Permanent', 'Active', '2022-05-03', 2800
FROM departments d WHERE d.name='IT'
ON DUPLICATE KEY UPDATE position_title=VALUES(position_title), status=VALUES(status), base_salary=VALUES(base_salary);

INSERT INTO employees (first_name, last_name, email, phone, department_id, position_title, contract_type, status, hire_date, base_salary)
SELECT 'Lina', 'Karim', 'lina.karim@company.com', '+212600333333', d.id, 'Accountant', 'Permanent', 'On Leave', '2022-07-20', 2600
FROM departments d WHERE d.name='Finance'
ON DUPLICATE KEY UPDATE position_title=VALUES(position_title), status=VALUES(status), base_salary=VALUES(base_salary);

INSERT INTO attendance_records (employee_id, attendance_date, check_in, check_out, status)
SELECT e.id, CURDATE(), '08:55:00', '17:10:00', 'Present' FROM employees e WHERE e.email='sara.ali@company.com'
ON DUPLICATE KEY UPDATE check_in=VALUES(check_in), check_out=VALUES(check_out), status=VALUES(status);

INSERT INTO attendance_records (employee_id, attendance_date, check_in, check_out, status)
SELECT e.id, CURDATE(), '09:20:00', NULL, 'Late' FROM employees e WHERE e.email='ahmed.omar@company.com'
ON DUPLICATE KEY UPDATE check_in=VALUES(check_in), check_out=VALUES(check_out), status=VALUES(status);

INSERT INTO leave_requests (employee_id, leave_type, start_date, end_date, duration_days, reason, status, approval_note, attachment_name)
SELECT e.id, 'Annual Leave', '2026-05-12', '2026-05-15', 4, 'Family trip', 'Pending', 'Awaiting review', 'leave_plan.pdf'
FROM employees e WHERE e.email='sara.ali@company.com'
AND NOT EXISTS (
  SELECT 1 FROM leave_requests lr
  WHERE lr.employee_id=e.id AND lr.start_date='2026-05-12' AND lr.end_date='2026-05-15'
);

INSERT INTO payroll_records (employee_id, payroll_month, base_salary, bonuses, deductions, net_salary, payment_date, payment_status)
SELECT e.id, '2026-05', 3500, 300, 150, 3650, '2026-05-30', 'Paid'
FROM employees e WHERE e.email='sara.ali@company.com'
ON DUPLICATE KEY UPDATE base_salary=VALUES(base_salary), bonuses=VALUES(bonuses), deductions=VALUES(deductions), net_salary=VALUES(net_salary), payment_status=VALUES(payment_status);

INSERT INTO payroll_records (employee_id, payroll_month, base_salary, bonuses, deductions, net_salary, payment_date, payment_status)
SELECT e.id, '2026-05', 2800, 200, 100, 2900, '2026-05-30', 'Paid'
FROM employees e WHERE e.email='ahmed.omar@company.com'
ON DUPLICATE KEY UPDATE base_salary=VALUES(base_salary), bonuses=VALUES(bonuses), deductions=VALUES(deductions), net_salary=VALUES(net_salary), payment_status=VALUES(payment_status);

INSERT INTO reports (report_name, report_type, department_scope, generated_date, created_by, status)
VALUES
  ('Monthly Attendance Summary', 'Attendance Report', 'All Departments', '2026-05-30', 'HR Admin', 'Ready'),
  ('Payroll Overview May 2026', 'Payroll Report', 'Finance', '2026-05-30', 'HR Admin', 'Ready'),
  ('Leave Requests Q2', 'Leave Report', 'All Departments', '2026-05-28', 'Manager', 'Processing')
ON DUPLICATE KEY UPDATE status=VALUES(status);

INSERT INTO payroll_batches
  (payroll_month, department_scope, employee_group, base_salary_source, bonus_rules, deduction_rules, payment_date)
SELECT '2026-05', 'All Departments', 'All Employees', 'Base table', 'Standard monthly bonus rules', 'Tax and social deduction rules', '2026-05-30'
WHERE NOT EXISTS (
  SELECT 1 FROM payroll_batches WHERE payroll_month='2026-05' AND department_scope='All Departments'
);

INSERT INTO system_events (event_type, payload_json)
SELECT 'bootstrap', JSON_OBJECT('message', 'Initial SIRHDB bootstrap complete')
WHERE NOT EXISTS (SELECT 1 FROM system_events WHERE event_type='bootstrap');
