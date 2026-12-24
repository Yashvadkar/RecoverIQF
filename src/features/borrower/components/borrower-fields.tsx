import { useId, useState } from "react";
import { getDayKeyIST } from "@/lib/format";
import styles from "./borrower.module.css";

interface FieldsProps {
  limit: number;
  today: string;
  wholeRupees?: boolean;
  amount?: string;
  date?: string;
  onAmount?: (value: string) => void;
  onDate?: (value: string) => void;
  showDate?: boolean;
}

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2,
});

export function BorrowerFields({
  limit, today, wholeRupees, amount, date, onAmount, onDate, showDate = true,
}: FieldsProps) {
  const id = useId();
  const [draft, setDraft] = useState(String(limit));
  const [dueDate, setDueDate] = useState("");
  const [touched, setTouched] = useState({amount:false, date:false});
  const maxDate = getDayKeyIST(Date.parse(today) + 60 * 86400000);
  const rawAmount = amount ?? draft;
  const value = Number(rawAmount);
  const selectedDate = date ?? dueDate;
  const minimum = wholeRupees ? 1 : 0.01;
  const amountError = !Number.isFinite(value) || value < minimum || value > limit
    ? "Enter an amount between " + currency.format(minimum) + " and " + currency.format(limit) + "."
    : wholeRupees && !Number.isInteger(value) ? "Enter a whole rupee amount."
    : Math.abs(value * 100 - Math.round(value * 100)) > 1e-6 ? "Use up to two decimal places." : "";
  const dateError = !selectedDate || selectedDate < today || selectedDate > maxDate
    ? "Choose today or a date within the next 60 days." : "";
  const invalidAmount = touched.amount && !!amountError;
  const invalidDate = touched.date && !!dateError;
  return <>
    <label className={styles.field}>Amount (₹)
      <input name="amount" type="number" inputMode={wholeRupees ? "numeric" : "decimal"}
        required min={minimum} max={limit} step={minimum} value={rawAmount}
        aria-invalid={invalidAmount} aria-describedby={id + "-amount"}
        onInvalid={() => setTouched(prev => ({...prev, amount:true}))}
        onBlur={() => setTouched(prev => ({...prev, amount:true}))}
        onChange={e => {
          (onAmount ?? setDraft)(e.target.value);
          setTouched(prev => ({...prev, amount:true}));
        }} />
      <span id={id + "-amount"} aria-live="polite">{invalidAmount ? amountError : "Up to " + currency.format(limit)}</span>
    </label>
    {showDate && <label className={styles.field}>Payment date
      <input name="date" type="date" required min={today} max={maxDate} value={selectedDate}
        aria-invalid={invalidDate} aria-describedby={id + "-date"}
        onInvalid={() => setTouched(prev => ({...prev, date:true}))}
        onBlur={() => setTouched(prev => ({...prev, date:true}))}
        onChange={e => {
          (onDate ?? setDueDate)(e.target.value);
          setTouched(prev => ({...prev, date:true}));
        }} />
      <span id={id + "-date"} aria-live="polite">{invalidDate ? dateError : "Dates follow Indian Standard Time."}</span>
    </label>}
  </>;
}
