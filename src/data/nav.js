/** The four decision areas plus the upload tool, shared by the sidebar and App.jsx. */
import { Banknote, FileUp, Gauge, LineChart, ShoppingCart } from "lucide-react";

export const NAV_ITEMS = [
  { id: "today", label: "Order today", icon: ShoppingCart, question: "What will run out, and what should I order?" },
  { id: "cash", label: "Inventory & cash", icon: Banknote, question: "Where is my money tied up?" },
  { id: "trust", label: "Forecast & service", icon: LineChart, question: "Can I trust the numbers, and what service do I buy?" },
  { id: "suppliers", label: "Suppliers", icon: Gauge, question: "Which suppliers earn their volume?" },
  { id: "yours", label: "Your data", icon: FileUp, question: "What should I order, from my own stock file?" },
];
