import React, { useEffect, useState, useMemo } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import "../styles/TotalReceived.css";

const BASE_URL = "http://192.168.29.50:5001";

/* ================= DATE HELPERS ================= */
const parseDate = (raw) => {
  if (!raw) return null;
  if (typeof raw === "string" && raw.includes(".")) {
    const [dd, mm, yyyy] = raw.split(".");
    return new Date(yyyy, mm - 1, dd);
  }
  const d = new Date(raw);
  return isNaN(d) ? null : d;
};

const formatDate = (d) => {
  if (!d) return "-";
  return `${String(d.getDate()).padStart(2, "0")}.${String(
    d.getMonth() + 1
  ).padStart(2, "0")}.${d.getFullYear()}`;
};

const dayStart = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export default function TotalReceived() {
  const [customers, setCustomers] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [selectedVillage, setSelectedVillage] = useState("");

  // 📅 Date Range
  const [fromDate, setFromDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [toDate, setToDate] = useState(
    new Date().toISOString().split("T")[0]
  );

  /* ================= FETCH CUSTOMERS ================= */
  useEffect(() => {
    const fetchAll = async () => {
      try {
        const res = await axios.get(`${BASE_URL}/api/customers`);
        setCustomers(res.data || []);
      } catch {
        alert("Server connection failed!");
      }
    };
    fetchAll();
  }, []);

  /* ================= UNIQUE VILLAGES ================= */
  const villages = useMemo(() => {
    return [...new Set(customers.map((c) => c.village).filter(Boolean))].sort();
  }, [customers]);

  /* ================= ALL COLLECTION ROWS ================= */
  const allRows = useMemo(() => {
    let rows = [];

    customers.forEach((c) => {
      // ❌ Cancelled customers hide
      if (c.status?.toLowerCase().includes("cancel")) return;
      const bookingDate = parseDate(c.date);
      if (bookingDate && c.bookingAmount) {
        rows.push({
          date: bookingDate,
          customerId: c.customerId,
          name: c.name,
          location: c.location,
          village: c.village,
          status: c.status,
          amount: Number(c.bookingAmount),
          type: "Booking",
        });
      }

      (c.installments || []).forEach((inst) => {
        const instDate = parseDate(
          inst.installmentDate || inst.date || inst.paymentDate
        );
        const amt = Number(
          inst.receivedAmount || inst.installmentAmount || inst.amount || 0
        );
        if (instDate && amt > 0) {
          rows.push({
            date: instDate,
            customerId: c.customerId,
            name: c.name,
            village: c.village,
            status: c.status,
            amount: amt,
            type: "Installment",
          });
        }
      });
    });

    return rows;
  }, [customers]);

  /* ================= DATE RANGE FILTER ================= */
  const filteredRows = useMemo(() => {
    const from = dayStart(new Date(fromDate));
    const to = dayStart(new Date(toDate));

    return allRows
      .filter(
        (r) =>
          dayStart(r.date) >= from && dayStart(r.date) <= to
      )
      .filter(
        (r) =>
          r.customerId.toLowerCase().includes(searchText.toLowerCase()) ||
          r.name.toLowerCase().includes(searchText.toLowerCase())
      )
      .filter((r) => !selectedVillage || r.village === selectedVillage)
      .sort((a, b) => b.date - a.date);
  }, [allRows, fromDate, toDate, searchText, selectedVillage]);

  /* ================= TOTALS ================= */
  const totalAmount = useMemo(
    () => filteredRows.reduce((s, r) => s + r.amount, 0),
    [filteredRows]
  );

  /* ================= EXCEL ================= */
  const exportExcel = () => {
    const ws = XLSX.utils.json_to_sheet(
      filteredRows.map((r) => ({
        Date: formatDate(r.date),
        "Customer ID": r.customerId,
        Name: r.name,
        Village: r.village,
        Type: r.type,
        Amount: r.amount,
      }))
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Collection");
    const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    saveAs(new Blob([out]), "Collection_Report.xlsx");
  };

  /* ================= PDF ================= */
  const exportPDF = () => {
    const doc = new jsPDF();
    doc.text("Daily Collection Report", 14, 15);
    autoTable(doc, {
      startY: 20,
      head: [["Date", "Customer ID", "Name", "Village", "Type", "Amount"]],
      body: filteredRows.map((r) => [
        formatDate(r.date),
        r.customerId,
        r.name,
        r.village,
        r.type,
        r.amount,
      ]),
    });
    doc.save("Daily_Collection.pdf");
  };

  /* ================= UI ================= */
  return (
    <div className="total-received-container">
      <h2>Collection Report</h2>

      <div className="total-box">
        <h3>Total Collection</h3>
        <p className="total-amount">₹{totalAmount.toLocaleString()}</p>
      </div>

      {/* ===== FILTERS ===== */}
      <div className="filter-container">
        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />

        <input
          type="text"
          placeholder="Search Customer"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />

        <select value={selectedVillage} onChange={(e) => setSelectedVillage(e.target.value)}>
          <option value="">All Villages</option>
          {villages.map((v, i) => (
            <option key={i}>{v}</option>
          ))}
        </select>

        <button onClick={exportExcel}>Excel</button>
        <button onClick={exportPDF}>PDF</button>
      </div>

      {/* ===== TABLE ===== */}
      <table className="report-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Customer ID</th>
            <th>Name</th>
             <th>Location</th>
            <th>Village</th>
            <th>Type</th>
            <th>Amount ₹</th>
          </tr>
        </thead>
        <tbody>
          {filteredRows.length ? (
            filteredRows.map((r, i) => (
              <tr key={i}>
                <td>{formatDate(r.date)}</td>
                <td>{r.customerId}</td>
                <td>{r.name}</td>
                <td>{r.location}</td>
                <td>{r.village}</td>
                <td>{r.type}</td>
                <td className="right">₹{r.amount.toLocaleString()}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan="6" align="center">No Data Found</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
