import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth.jsx";
import { Spinner } from "./ui.jsx";

export default function RequireAuth({ children, admin = false }) {
  const { user, ready } = useAuth();
  const location = useLocation();

  if (!ready) return <Spinner label="Checking your session..." />;
  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  if (admin && user.role !== "ADMIN") {
    return <Navigate to="/" replace />;
  }
  return children;
}
