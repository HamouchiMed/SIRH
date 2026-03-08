(function () {
  const API_BASE =
    window.location.protocol === "file:" ? "http://localhost:3002" : "";

  async function postJson(url, data) {
    const res = await fetch(API_BASE + url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  }

  function announce(msg) {
    console.log("[DB Sync]", msg);
  }

  // Employees page
  const employeeForm = document.getElementById("employeeForm");
  if (employeeForm && !window.__EMPLOYEES_NATIVE_DB) {
    employeeForm.addEventListener("submit", async function () {
      try {
        await postJson("/api/employees", {
          firstName: document.getElementById("firstName")?.value?.trim() || "",
          lastName: document.getElementById("lastName")?.value?.trim() || "",
          email: document.getElementById("email")?.value?.trim() || "",
          phone: document.getElementById("phone")?.value?.trim() || "",
          department: document.getElementById("department")?.value?.trim() || "",
          position: document.getElementById("position")?.value?.trim() || "",
          salary: document.getElementById("salary")?.value?.trim() || 0,
          hireDate: document.getElementById("hireDate")?.value || null,
          contractType: document.getElementById("contractType")?.value?.trim() || "Permanent",
          status: document.getElementById("status")?.value || "Active",
        });
        announce("Employee saved to DB");
      } catch (err) {
        console.error("Employee DB save failed:", err.message);
      }
    });
  }

  // Departments page
  const departmentForm = document.getElementById("departmentForm");
  if (departmentForm && !window.__DEPARTMENTS_NATIVE_DB) {
    departmentForm.addEventListener("submit", async function () {
      try {
        await postJson("/api/departments", {
          name: document.getElementById("deptName")?.value?.trim() || "",
          managerName: document.getElementById("deptManager")?.value?.trim() || "",
          description: document.getElementById("deptDescription")?.value?.trim() || "",
          creationDate: document.getElementById("deptCreationDate")?.value || null,
        });
        announce("Department saved to DB");
      } catch (err) {
        console.error("Department DB save failed:", err.message);
      }
    });
  }

  // Leave page
  const newLeaveForm = document.getElementById("newLeaveForm") || document.getElementById("newForm");
  if (newLeaveForm && !window.__LEAVE_NATIVE_DB) {
    newLeaveForm.addEventListener("submit", async function () {
      try {
        await postJson("/api/leave-requests", {
          employeeName:
            document.getElementById("employeeName")?.value?.trim() ||
            document.getElementById("nEmp")?.value?.trim() ||
            "",
          department:
            document.getElementById("employeeDepartment")?.value?.trim() ||
            document.getElementById("nDep")?.value?.trim() ||
            "",
          leaveType:
            document.getElementById("leaveType")?.value ||
            document.getElementById("nType")?.value ||
            "Other",
          startDate: document.getElementById("startDate")?.value || document.getElementById("nFrom")?.value || null,
          endDate: document.getElementById("endDate")?.value || document.getElementById("nTo")?.value || null,
          reason: document.getElementById("reason")?.value?.trim() || document.getElementById("nReason")?.value?.trim() || "",
          status:
            document.getElementById("leaveStatus")?.value ||
            document.getElementById("nSt")?.value ||
            "Pending",
          attachmentName:
            document.getElementById("attachment")?.files?.[0]?.name ||
            document.getElementById("nAtt")?.files?.[0]?.name ||
            null,
        });
        announce("Leave request saved to DB");
      } catch (err) {
        console.error("Leave DB save failed:", err.message);
      }
    });
  }

  // Reports page
  const createForm = document.getElementById("createForm");
  if (createForm && !window.__REPORTS_NATIVE_DB) {
    createForm.addEventListener("submit", async function () {
      try {
        await postJson("/api/reports", {
          reportName: document.getElementById("rName")?.value?.trim() || "",
          reportType: document.getElementById("rType")?.value || "Custom Report",
          department: document.getElementById("rDep")?.value?.trim() || "All Departments",
          createdBy: "HR Admin",
          status: "Processing",
        });
        announce("Report request saved to DB");
      } catch (err) {
        console.error("Report DB save failed:", err.message);
      }
    });
  }

  // Payroll page
  const genForm = document.getElementById("genForm");
  if (genForm && !window.__PAYROLL_NATIVE_DB) {
    genForm.addEventListener("submit", async function () {
      try {
        await postJson("/api/payroll-batches", {
          payrollMonth: document.getElementById("gMonth")?.value || "",
          department: document.getElementById("gDep")?.value?.trim() || "",
          employeeGroup: document.getElementById("gGroup")?.value?.trim() || "",
          baseSalarySource: document.getElementById("gBase")?.value?.trim() || "",
          bonusRules: document.getElementById("gBonus")?.value?.trim() || "",
          deductionRules: document.getElementById("gDed")?.value?.trim() || "",
          paymentDate: document.getElementById("gDate")?.value || "",
        });
        announce("Payroll batch saved to DB");
      } catch (err) {
        console.error("Payroll DB save failed:", err.message);
      }
    });
  }

  // Settings page
  document.querySelectorAll(".saveable").forEach(function (form) {
    if (window.__SETTINGS_NATIVE_DB) return;
    form.addEventListener("submit", async function () {
      try {
        await postJson("/api/settings-events", {
          section: form.closest(".card")?.querySelector("h3")?.textContent || "Settings",
          action: "save",
        });
      } catch (err) {
        console.error("Settings event DB save failed:", err.message);
      }
    });
  });
})();
