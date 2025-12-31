import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import "../styles/TotalCollection.css";

/* ================= DATE FORMATTER ================= */
const formatDateDMY = (dateValue) => {
  if (!dateValue) return "-";
  const d = new Date(dateValue);
  if (isNaN(d)) return "-";
  return `${String(d.getDate()).padStart(2, "0")}.${String(
    d.getMonth() + 1
  ).padStart(2, "0")}.${d.getFullYear()}`;
};

/* ================= FINANCIAL YEAR ================= */
const getFinancialYear = () => {
  const today = new Date();
  const year =
    today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;

  return {
    start: new Date(year, 3, 1),
    end: new Date(year + 1, 2, 31),
    label: `${year}-${(year + 1).toString().slice(2)}`,
  };
};

/* ================= STATUS MATCH (Robust) ================= */
const matchStatus = (status, filter) => {
  if (filter === "all") return true;
  if (!status) return false;

  const normalizedStatus = status.trim().toLowerCase();
  const normalizedFilter = filter.trim().toLowerCase();

  // Map possible variations
  if (
    normalizedStatus === "saledeed done" ||
    normalizedStatus === "sale deed done" ||
    normalizedStatus === "sale-deed done"
  ) {
    return normalizedFilter === "saledeed done";
  }
  if (normalizedStatus === "active customer") {
    return normalizedFilter === "active customer";
  }

  return normalizedStatus === normalizedFilter;
};

const FinancialYearRevenue = () => {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedMonth, setSelectedMonth] = useState(new Date());
  const [fyStatusFilter, setFyStatusFilter] = useState("all");
  const [monthStatusFilter, setMonthStatusFilter] = useState("all");
  const [monthTypeFilter, setMonthTypeFilter] = useState("all"); // "all", "booking", "installment"

  /* PAGINATION */
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 10;

  /* ================= FETCH ================= */
  useEffect(() => {
    axios
      .get("http://192.168.29.50:5001/api/customers")
      .then((res) => setCustomers(res.data || []))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedMonth, monthStatusFilter, monthTypeFilter]);

  const fy = useMemo(() => getFinancialYear(), []);

  /* ================= FY CUSTOMERS ================= */
  const fyCustomers = useMemo(() => {
    return customers.filter((c) => {
      if (!c.date) return false;
      const d = new Date(c.date);
      return d >= fy.start && d <= fy.end && matchStatus(c.status, fyStatusFilter);
    });
  }, [customers, fy, fyStatusFilter]);

  /* ================= MONTH CUSTOMERS ================= */
  const monthCustomers = useMemo(() => {
    return customers.filter((c) => {
      if (!c.date) return false;
      const d = new Date(c.date);
      return (
        d.getMonth() === selectedMonth.getMonth() &&
        d.getFullYear() === selectedMonth.getFullYear() &&
        matchStatus(c.status, monthStatusFilter)
      );
    });
  }, [customers, selectedMonth, monthStatusFilter]);

  /* ================= STATS ================= */
  const calculateStats = (list) => {
    let revenue = 0,
      received = 0,
      balance = 0,
      active = 0,
      saledeed = 0,
      bookingCount = 0,
      installmentCount = 0;

    list.forEach((c) => {
      const installmentsSum =
        c.installments?.reduce(
          (sum, i) => sum + Number(i.receivedAmount || 0),
          0
        ) || 0;

      revenue += Number(c.totalAmount || 0);
      received += Number(c.receivedAmount || 0) + installmentsSum;
      balance += Number(c.balanceAmount || 0);

      if (matchStatus(c.status, "active customer")) active++;
      if (matchStatus(c.status, "saledeed done")) saledeed++;

      if (c.bookingAmount > 0) bookingCount++;
      if (c.installments?.length > 0)
        installmentCount += c.installments.filter(
          (i) => Number(i.receivedAmount) > 0
        ).length;
    });

    return { revenue, received, balance, active, saledeed, bookingCount, installmentCount };
  };

  const fyStats = useMemo(() => calculateStats(fyCustomers), [fyCustomers]);
  const monthStats = useMemo(() => calculateStats(monthCustomers), [monthCustomers]);

  /* ================= TABLE ROWS ================= */
  const tableRows = useMemo(() => {
    const rows = [];

    monthCustomers.forEach((c) => {
      if ((monthTypeFilter === "all" || monthTypeFilter === "booking") && c.bookingAmount > 0) {
        rows.push({
          date: c.date,
          customerId: c.customerId,
          name: c.name,
          type: "Booking",
          received: c.bookingAmount,
          balance: c.balanceAmount,
          status: c.status,
        });
      }

      if ((monthTypeFilter === "all" || monthTypeFilter === "installment") && c.installments?.length > 0) {
        c.installments.forEach((i) => {
          const instDate = new Date(i.installmentDate);
          if (
            i.receivedAmount > 0 &&
            instDate.getMonth() === selectedMonth.getMonth() &&
            instDate.getFullYear() === selectedMonth.getFullYear()
          ) {
            rows.push({
              date: i.installmentDate,
              customerId: c.customerId,
              name: c.name,
              type: "Installment",
              received: i.receivedAmount,
              balance: c.balanceAmount,
              status: c.status,
            });
          }
        });
      }
    });

    return rows.sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [monthCustomers, monthTypeFilter, selectedMonth]);

  /* ================= PAGINATION ================= */
  const totalPages = Math.ceil(tableRows.length / rowsPerPage);
  const paginatedRows = tableRows.slice(
    (currentPage - 1) * rowsPerPage,
    currentPage * rowsPerPage
  );

  /* ================= MONTHLY EXCEL EXPORT ================= */
  const exportMonthlyExcel = () => {
    if (tableRows.length === 0) {
      alert("No data to export");
      return;
    }

    const excelData = tableRows.map((r, index) => ({
      "Sr No": index + 1,
      Date: formatDateDMY(r.date),
      "Customer ID": r.customerId,
      Name: r.name,
      Type: r.type,
      Received: r.received,
      Balance: r.balance,
      Status: r.status,
    }));

    const ws = XLSX.utils.json_to_sheet(excelData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Monthly Customers");

    const monthLabel = selectedMonth.toLocaleString("default", {
      month: "long",
      year: "numeric",
    });

    XLSX.writeFile(
      wb,
      `Monthly_Customers_${monthLabel}_${monthStatusFilter}_${monthTypeFilter}.xlsx`
    );
  };

  /* ================= JSX ================= */
  return (
    <div className="fy-revenue-container">
      {loading ? (
        <p>Loading...</p>
      ) : (
        <>
          {/* FY HEADER */}
          <div className="summary-header">
            <h2 className="page-title">
              Financial Year Revenue ({fy.label})
            </h2>

            <select
              value={fyStatusFilter}
              onChange={(e) => setFyStatusFilter(e.target.value)}
            >
              <option value="all">All</option>
              <option value="active customer">Active Customer</option>
              <option value="saledeed done">SaleDeed Done</option>
            </select>
          </div>

          {/* FY CARDS */}
          <div className="cards">
            <div className="card blue">
              <h4>FY Total Revenue</h4>
              <p>₹{fyStats.revenue.toLocaleString()}</p>
            </div>
            <div className="card green">
              <h4>FY Received</h4>
              <p>₹{fyStats.received.toLocaleString()}</p>
            </div>
            <div className="card red">
              <h4>FY Balance</h4>
              <p>₹{fyStats.balance.toLocaleString()}</p>
            </div>
            <div className="card purple">
              <h4>Active Customers</h4>
              <p>{fyStats.active}</p>
            </div>
            <div className="card orange">
              <h4>SaleDeed Done</h4>
              <p>{fyStats.saledeed}</p>
            </div>
            <div className="card teal">
              <h4>Booking Count</h4>
              <p>{fyStats.bookingCount}</p>
            </div>
            <div className="card pink">
              <h4>Installment Count</h4>
              <p>{fyStats.installmentCount}</p>
            </div>
          </div>

          {/* MONTH PICKER */}
          <div className="month-picker">
            <label>Select Month: </label>
            <input
              type="month"
              value={`${selectedMonth.getFullYear()}-${String(
                selectedMonth.getMonth() + 1
              ).padStart(2, "0")}`}
              onChange={(e) => setSelectedMonth(new Date(e.target.value))}
            />
          </div>

          {/* MONTH HEADER + EXPORT */}
          <div className="summary-header">
            <h3 className="section-title">
              Monthly Summary (
              {selectedMonth.toLocaleString("default", {
                month: "long",
                year: "numeric",
              })}
              )
            </h3>

            <div style={{ display: "flex", gap: "10px" }}>
              <select
                value={monthStatusFilter}
                onChange={(e) => setMonthStatusFilter(e.target.value)}
              >
                <option value="all">All Status</option>
                <option value="active customer">Active Customer</option>
                <option value="saledeed done">SaleDeed Done</option>
              </select>

              <select
                value={monthTypeFilter}
                onChange={(e) => setMonthTypeFilter(e.target.value)}
              >
                <option value="all">All</option>
                <option value="booking">Booking</option>
                <option value="installment">Installment</option>
              </select>

              <button className="export-btn" onClick={exportMonthlyExcel}>
                Export Excel
              </button>
            </div>
          </div>

          {/* MONTH CARDS */}
          <div className="cards">
            <div className="card blue">
              <h4>Month Total Revenue</h4>
              <p>₹{monthStats.revenue.toLocaleString()}</p>
            </div>
            <div className="card green">
              <h4>Month Received</h4>
              <p>₹{monthStats.received.toLocaleString()}</p>
            </div>
            <div className="card red">
              <h4>Month Balance</h4>
              <p>₹{monthStats.balance.toLocaleString()}</p>
            </div>
            <div className="card purple">
              <h4>Active Customers</h4>
              <p>{monthStats.active}</p>
            </div>
            <div className="card orange">
              <h4>SaleDeed Done</h4>
              <p>{monthStats.saledeed}</p>
            </div>
            <div className="card teal">
              <h4>Booking Count</h4>
              <p>{monthStats.bookingCount}</p>
            </div>
            <div className="card pink">
              <h4>Installment Count</h4>
              <p>{monthStats.installmentCount}</p>
            </div>
          </div>

          {/* TABLE */}
          <table className="revenue-table">
            <thead>
              <tr>
                <th>Sr No</th>
                <th>Date</th>
                <th>ID</th>
                <th>Name</th>
                <th>Type</th>
                <th>Received</th>
                <th>Balance</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {paginatedRows.map((r, index) => (
                <tr key={r.customerId + r.date}>
                  <td>{(currentPage - 1) * rowsPerPage + index + 1}</td>
                  <td>{formatDateDMY(r.date)}</td>
                  <td>{r.customerId}</td>
                  <td>{r.name}</td>
                  <td>{r.type}</td>
                  <td>₹{r.received.toLocaleString()}</td>
                  <td>₹{r.balance.toLocaleString()}</td>
                  <td>{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* PAGINATION */}
          {totalPages > 1 && (
            <div className="pagination">
              <button
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                disabled={currentPage === 1}
              >
                Previous
              </button>

              <span>
                Page {currentPage} of {totalPages}
              </span>

              <button
                onClick={() =>
                  setCurrentPage((p) => Math.min(p + 1, totalPages))
                }
                disabled={currentPage === totalPages}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default FinancialYearRevenue;
