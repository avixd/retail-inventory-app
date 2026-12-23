/** The four decision areas, shared by the sidebar and App.jsx. */
import { Banknote, Gauge, LineChart, ShoppingCart } from "lucide-react";

export const NAV_ITEMS = [
  { id: "today", label: "Order today", icon: ShoppingCart, question: "What will run out, and what should I order?" },
  { id: "cash", label: "Inventory & cash", icon: Banknote, question: "Where is my money tied up?" },
  { id: "trust", label: "Forecast & service", icon: LineChart, question: "Can I trust the numbers, and what service do I buy?" },
  { id: "suppliers", label: "Suppliers", icon: Gauge, question: "Which suppliers earn their volume?" },
];
