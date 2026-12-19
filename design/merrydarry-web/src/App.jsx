import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/app/shell";
import Landing from "@/pages/Landing";
import VillagePage from "@/pages/Village";
import CommunityPage from "@/pages/Community";
import MatchesPage from "@/pages/Matches";
import MePage from "@/pages/Me";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route element={<AppShell />}>
          <Route path="/home" element={<VillagePage />} />
          <Route path="/community" element={<CommunityPage />} />
          <Route path="/matches" element={<MatchesPage />} />
          <Route path="/me" element={<MePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
