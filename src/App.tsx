import { useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import Navbar from "./components/Navbar";
import Dashboard from "./pages/Dashboard";
import SettingsPage from "./pages/Settings";
import { currentMonth } from "./lib/dates";
import "./App.css";
import Transactions from "./pages/Transactions";
import Accounts from "./pages/Accounts";

function App() {
  const [month, setMonth] = useState(currentMonth);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-title">
          <NavLink to="/" end>
            Nityk Budget
          </NavLink>
        </div>

        <nav className="sidebar-nav">
          <NavLink to="/" end>
            Dashboard
          </NavLink>
          <NavLink to="/transactions">Transactions</NavLink>
          <NavLink to="/accounts">Accounts</NavLink>
          <NavLink to="/settings">Settings</NavLink>
        </nav>
      </aside>

      <div className="main">
        <Navbar month={month} onMonthChange={setMonth} />

        <main className="content">
          <Routes>
            <Route path="/" element={<Dashboard month={month} />} />
            <Route
              path="/transactions"
              element={<Transactions month={month} />}
            />
            <Route path="/accounts" element={<Accounts />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<p>Page not found.</p>} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default App;
