import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { Layout } from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import LoginPage from "./pages/Login";
import RegisterPage from "./pages/Register";
import DashboardPage from "./pages/Dashboard";
import ReportsPage from "./pages/Reports";
import TransactionsPage from "./pages/Transactions";
import AccountsPage from "./pages/Accounts";
import GoalsPage from "./pages/Goals";
import InvestmentsPage from "./pages/Investments";
import SettingsPage from "./pages/Settings";
import PlanPage from "./pages/Plan";

export default function App() {
  const { loading } = useAuth();
  if (loading) {
    return <div className="flex h-full items-center justify-center text-slate-400">Cargando...</div>;
  }

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/plan" element={<PlanPage />} />
          <Route path="/accounts" element={<AccountsPage />} />
          <Route path="/goals" element={<GoalsPage />} />
          <Route path="/investments" element={<InvestmentsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          {/* TODO: Phase 3 - /simulators */}
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
