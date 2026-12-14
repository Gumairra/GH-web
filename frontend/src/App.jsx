import { BrowserRouter, Routes, Route } from "react-router-dom";

import MainLayout from "./layouts/MainLayout";

import Dashboard from "./pages/Dashboard";
import Statistics from "./pages/Statistics";
import DummyDashboard from "./pages/DummyDashboard";


function App() {
  return (
    <BrowserRouter>
      <MainLayout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/statistics" element={<Statistics />} />
          <Route path="/dummy-dashboard" element={<DummyDashboard />} />
          <Route path="/dummydashboard" element={<DummyDashboard />} />
        </Routes>
      </MainLayout>
    </BrowserRouter>
  );
}

export default App;