import React, { useState, useEffect } from "react";
import axios from "axios";
import { BASE_URL } from "../config.js";
import "./EditCustomerModal.css";

function EditCustomerModal({ show, onClose, customer, onSave }) {
  const [formData, setFormData] = useState({ ...customer });
  const [loading, setLoading] = useState(false);

  const formatDate = (date) => {
    if (!date) return "";
    try {
      return date.toString().substring(0, 10);
    } catch {
      return "";
    }
  };
  // Initialize formData when customer changes
  useEffect(() => {
    if (!customer) return;
    const updated = { ...customer };
    updated.date = formatDate(customer.date);
    updated.chequeDate = formatDate(customer.chequeDate);
    updated.clearDate = formatDate(customer.clearDate);
    updated.dueDate = formatDate(customer.dueDate);
    updated.nextDueDate = formatDate(customer.nextDueDate);

    if (customer.installments) {
      updated.installments = customer.installments.map((inst) => ({
        ...inst,
        installmentDate: formatDate(inst.installmentDate),
        chequeDate: formatDate(inst.chequeDate),
        nextDueDate: formatDate(inst.nextDueDate),
        clearDate: formatDate(inst.clearDate),
      }));
    }

    // ⚡️ initial calc of received & balance
    const totalReceived = (Number(customer.receivedAmount) || 0) +
      (customer.installments || []).reduce((sum, i) => sum + (Number(i.receivedAmount) || 0), 0);
    const balanceAmount = (Number(customer.totalAmount) || 0) - (Number(customer.bookingAmount) || 0) - totalReceived;

    updated.receivedAmount = totalReceived;
    updated.balanceAmount = balanceAmount;

    setFormData(updated);
  }, [customer]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // 🔥 UPDATE INSTALLMENT FIELD WITH LIVE AUTO-CALC
  const updateInstallmentField = (index, field, value) => {
    const updatedInstallments = [...formData.installments];
    updatedInstallments[index][field] = value;

    const initialReceived = Number(formData.receivedAmount) || 0;
    const totalInstallmentReceived = updatedInstallments.reduce((sum, i) => sum + (Number(i.receivedAmount) || 0), 0);
    const totalReceived = totalInstallmentReceived; // initial received is already included in installments
    const balanceAmount = (Number(formData.totalAmount) || 0) - (Number(formData.bookingAmount) || 0) - totalReceived;

    setFormData({
      ...formData,
      installments: updatedInstallments,
      receivedAmount: totalReceived,
      balanceAmount: balanceAmount
    });
  };

  // 🔥 ADD INSTALLMENT WITH AUTO-CALC
  const addInstallment = () => {
    const newInst = {
      installmentNo: (formData.installments?.length || 0) + 1,
      installmentDate: "",
      installmentAmount: "",
      receivedAmount: "",
      balanceAmount: "",
      bankName: "",
      paymentMode: "",
      chequeNo: "",
      chequeDate: "",
      nextDueDate: "",
      clearDate: "",
      remark: "",
      status: "Paid",
    };

    const updatedInstallments = [...(formData.installments || []), newInst];
    const totalInstallmentReceived = updatedInstallments.reduce((sum, i) => sum + (Number(i.receivedAmount) || 0), 0);
    const balanceAmount = (Number(formData.totalAmount) || 0) - (Number(formData.bookingAmount) || 0) - totalInstallmentReceived;

    setFormData({
      ...formData,
      installments: updatedInstallments,
      receivedAmount: totalInstallmentReceived,
      balanceAmount: balanceAmount
    });
  };

  const removeInstallment = (index) => {
    const updatedInstallments = [...formData.installments];
    updatedInstallments.splice(index, 1);

    const totalInstallmentReceived = updatedInstallments.reduce((sum, i) => sum + (Number(i.receivedAmount) || 0), 0);
    const balanceAmount = (Number(formData.totalAmount) || 0) - (Number(formData.bookingAmount) || 0) - totalInstallmentReceived;

    setFormData({
      ...formData,
      installments: updatedInstallments,
      receivedAmount: totalInstallmentReceived,
      balanceAmount: balanceAmount
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.put(`${BASE_URL}/api/customers/${customer._id}`, formData);

      onSave(formData); // Live update parent component
      alert("✅ Customer updated successfully!");
      onClose();
    } catch (err) {
      console.error("Update Error:", err.response || err);
      alert(
        "❌ Update failed! " +
          (err.response?.data?.message || "Please check server logs.")
      );
    } finally {
      setLoading(false);
    }
  };

  if (!show) return null;

  const fields = [
    "date","customerId","name","phone","address","location","village","aadharCard","panCard",
    "bookingArea","rate","totalAmount","bookingAmount","receivedAmount","balanceAmount",
    "bankName","stampDutyCharges","mouCharge","paymentMode","chequeNo","chequeDate",
    "nextDueDate","clearDate","callingBy","attendingBy","siteVisitBy","closingBy","remark","status",
  ];

  return (
    <div className="modal-overlay">
      <div className="modal-content">
        <h2>Edit Customer</h2>

        <form className="edit-customer-form">
          {fields.map((field) => (
            <div className="form-group" key={field}>
              <label>{field.replace(/([A-Z])/g, " $1")}</label>
              {field === "status" ? (
                <select name="status" value={formData.status || ""} onChange={handleChange}>
                  <option value="">Select Status</option>
                  <option value="Active Customer">Active Customer</option>
                   <option value="For Feit">For Feit</option>
                   <option value="Inactive Customer">Inactive Customer</option>
                  <option value="Cancelled">Cancelled</option>
                  <option value="Refunded">Refunded</option>
                  <option value="SALEDEED DONE">SALEDEED DONE</option>
                  <option value="BOOKING CANCELLED">BOOKING CANCELLED</option>
                  <option value="Cheque Bounce">Cheque Bounce</option>
                  <option value="Bounced">Bounced</option>
                  <option value="Pending">Pending</option>
                  <option value="Paid">Paid</option>
                  <option value="Cheque not clear">Cheque not clear</option>
                </select>
              ) : field === "paymentMode" ? (
                <select name="paymentMode" value={formData.paymentMode || ""} onChange={handleChange}>
                  <option value="">Select Payment Mode</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="GPay">GPay</option>
                  <option value="PhonePay">PhonePay</option>
                  <option value="BhimApp">BhimApp</option>
                  <option value="UPI">UPI</option>
                  <option value="Online">Online</option>
                  <option value="RTGS">RTGS</option>
                  <option value="NEFT">NEFT</option>
                  <option value="Card Payment">Card Payment</option>
                </select>
              ) : (
                <input
                  type={
                    field.toLowerCase().includes("date")
                      ? "date"
                      : field.toLowerCase().includes("amount") ||
                        field.toLowerCase().includes("rate")
                      ? "number"
                      : "text"
                  }
                  name={field}
                  value={formData[field] || ""}
                  onChange={handleChange}
                />
              )}
            </div>
          ))}

          <h3>Installments</h3>
          {(formData.installments || []).map((inst, index) => (
            <div className="installment-row" key={index}>
              <h4>Installment {index + 1}</h4>
              <input type="date" value={inst.installmentDate} onChange={(e)=>updateInstallmentField(index,"installmentDate",e.target.value)} />
              <input type="number" placeholder="Installment Amount" value={inst.installmentAmount} onChange={(e)=>updateInstallmentField(index,"installmentAmount",e.target.value)} />
              <input type="number" placeholder="Received Amount" value={inst.receivedAmount} onChange={(e)=>updateInstallmentField(index,"receivedAmount",e.target.value)} />
              <input type="number" placeholder="Balance Amount" value={inst.balanceAmount} onChange={(e)=>updateInstallmentField(index,"balanceAmount",e.target.value)} />
              <input type="text" placeholder="Bank Name" value={inst.bankName} onChange={(e)=>updateInstallmentField(index,"bankName",e.target.value)} />
              <select value={inst.paymentMode} onChange={(e)=>updateInstallmentField(index,"paymentMode",e.target.value)}>
                <option value="">Select Payment Mode</option>
                <option value="Cheque">Cheque</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="GPay">GPay</option>
                <option value="PhonePay">PhonePay</option>
                <option value="BhimApp">BhimApp</option>
                <option value="UPI">UPI</option>
                <option value="Online">Online</option>
                <option value="RTGS">RTGS</option>
                <option value="NEFT">NEFT</option>
                <option value="Card Payment">Card Payment</option>
              </select>
              <div className="date-field">
                <label>Cheque No / UPI Ref</label>
                <input type="text" placeholder="Cheque No / UPI Ref" value={inst.chequeNo} onChange={(e)=>updateInstallmentField(index,"chequeNo",e.target.value)} />
              </div>
              <div className="date-field">
                <label>Cheque Date</label>
                <input type="date" value={inst.chequeDate} onChange={(e)=>updateInstallmentField(index,"chequeDate",e.target.value)} />
              </div>
              <div className="date-field">
                <label>Next Due Date</label>
                <input type="date" value={inst.nextDueDate} onChange={(e)=>updateInstallmentField(index,"nextDueDate",e.target.value)} />
              </div>
              <div className="date-field">
                <label>Clear Date</label>
                <input type="date" value={inst.clearDate} onChange={(e)=>updateInstallmentField(index,"clearDate",e.target.value)} />
              </div>
              <textarea placeholder="Remark" value={inst.remark} onChange={(e)=>updateInstallmentField(index,"remark",e.target.value)} />
              <select value={inst.status} onChange={(e)=>updateInstallmentField(index,"status",e.target.value)}>
                <option value="">Select Status</option>
                <option value="Active Customer">Active Customer</option>
                <option value="Inactive Customer">Inactive Customer</option>
                <option value="For Feit">For Feit</option>
               <option value="Cancelled">Cancelled</option>
                <option value="Refunded">Refunded</option>
                <option value="SALEDEED DONE">SALEDEED DONE</option>
                <option value="BOOKING CANCELLED">BOOKING CANCELLED</option>
                <option value="Cheque Bounce">Cheque Bounce</option>
                <option value="Bounced">Bounced</option>
                <option value="Pending">Pending</option>
                <option value="Paid">Paid</option>
                <option value="Cheque not clear">Cheque not clear</option>
              </select>
              <button type="button" className="remove-btn" onClick={()=>removeInstallment(index)}>❌ Remove</button>
            </div>
          ))}

          <button type="button" onClick={addInstallment} className="add-btn">+ Add Installment</button>

          <div className="footer-buttons">
            <button type="button" className="close-btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="save-btn" onClick={handleSubmit} disabled={loading}>{loading ? "Updating..." : "Update"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default EditCustomerModal;
