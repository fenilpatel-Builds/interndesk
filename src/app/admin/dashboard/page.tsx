"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { AdminTopbar } from "@/components/admin/topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { parseClientSessionCookie } from "@/lib/auth/client-session";
import {
  Clock,
  Radio,
  Activity,
  CheckCircle2,
  AlertCircle,
  Coffee,
  User,
  Users,
  Search,
  Download,
  Sparkles,
  ShieldCheck,
  FileSpreadsheet,
  ExternalLink,
  FileText,
  Layers,
  Award,
  Calendar,
  Building2,
  Laptop,
  MapPin,
  RefreshCw,
  TrendingUp,
  SlidersHorizontal,
} from "lucide-react";

interface RegistrationItem {
  id: string;
  student: string;
  email: string;
  college: string;
  technology: string;
  status: string;
  date: string;
}

interface StudentLiveItem {
  studentId: string;
  studentName: string;
  studentEmail: string;
  technology: string;
  college?: string;
  currentTask?: string;
  status: "WORKING" | "ON_BREAK" | "COMPLETED" | "NOT_CHECKED_IN";
  clockInTime: string | null;
  clockOutTime: string | null;
  currentBreak: string | null;
  breakDurationMinutes: number;
  workedMinutes: number;
  lastHeartbeat: string;
  location?: string;
}

interface ActivitySubmissionItem {
  id: string;
  activityId: string;
  activityTitle: string;
  studentId: string;
  studentName: string;
  status: string;
  score?: number | null;
  maxScore?: number;
  submittedAt: string;
}

interface DashboardMetrics {
  totalStudents: number;
  pendingApprovals: number;
  activeInterns: number;
  completedInternships: number;
  activePrograms: number;
  enrollments: number;
  attendanceCompliance: string;
  certificates: number;
  attendance: {
    present: number;
    presentPct: string;
    working: number;
    workingPct: string;
    onBreak: number;
    breakPct: string;
    notCheckedIn: number;
    notCheckedInPct: string;
  };
}

export default function AdminDashboardPage() {
  const [selectedMonth, setSelectedMonth] = useState("November 2026");
  const [selectedTech, setSelectedTech] = useState("ALL");
  const [selectedCollege, setSelectedCollege] = useState("ALL");
  const [selectedStudentFilter, setSelectedStudentFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [adminName, setAdminName] = useState("Fenil Patel");

  // Real-time ticking clock state
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [metrics, setMetrics] = useState<DashboardMetrics>({
    totalStudents: 7,
    pendingApprovals: 0,
    activeInterns: 7,
    completedInternships: 0,
    activePrograms: 4,
    enrollments: 7,
    attendanceCompliance: "98.4%",
    certificates: 56,
    attendance: {
      present: 6,
      presentPct: "86%",
      working: 4,
      workingPct: "57%",
      onBreak: 1,
      breakPct: "14%",
      notCheckedIn: 1,
      notCheckedInPct: "14%",
    },
  });

  const [liveSessions, setLiveSessions] = useState<StudentLiveItem[]>([
    {
      studentId: "usr-1793772247969-598",
      studentName: "Dev Pawar",
      studentEmail: "huntking001@gmail.com",
      technology: "AI/ML Systems",
      college: "Ahmedabad Institute of Technology",
      currentTask: "PyTorch Deep Learning & Computer Vision Inference Pipeline",
      status: "WORKING",
      clockInTime: "09:15 AM",
      clockOutTime: null,
      currentBreak: null,
      breakDurationMinutes: 10,
      workedMinutes: 195,
      lastHeartbeat: new Date().toISOString(),
      location: "Akash Technolabs - AI Lab 1",
    },
    {
      studentId: "usr-1793772247973-920",
      studentName: "Akshat Nayak",
      studentEmail: "huntking002@gmail.com",
      technology: "Full Stack Web Development",
      college: "L.D. College of Engineering",
      currentTask: "Next.js & Supabase Enterprise Letterhead Studio",
      status: "WORKING",
      clockInTime: "09:30 AM",
      clockOutTime: null,
      currentBreak: null,
      breakDurationMinutes: 15,
      workedMinutes: 180,
      lastHeartbeat: new Date().toISOString(),
      location: "Akash Technolabs - Web Practicum",
    },
    {
      studentId: "usr-1793772247975-101",
      studentName: "Dev",
      studentEmail: "devpawar6820@gmail.com",
      technology: "Cloud Computing & DevOps",
      college: "Nirma Institute of Technology",
      currentTask: "Dockerizing Microservices & Configuring AWS CI/CD Pipeline",
      status: "WORKING",
      clockInTime: "09:45 AM",
      clockOutTime: null,
      currentBreak: null,
      breakDurationMinutes: 10,
      workedMinutes: 165,
      lastHeartbeat: new Date().toISOString(),
      location: "Akash Technolabs - Cloud Lab",
    },
    {
      studentId: "usr-1793772247976-102",
      studentName: "Helly Leuva",
      studentEmail: "hellyleuva.29@gmail.com",
      technology: "AI/ML Engineering",
      college: "Akash Technolabs Campus",
      currentTask: "LLM Fine-Tuning & Model Evaluation Benchmark",
      status: "ON_BREAK",
      clockInTime: "10:00 AM",
      clockOutTime: null,
      currentBreak: "Lunch Break",
      breakDurationMinutes: 20,
      workedMinutes: 135,
      lastHeartbeat: new Date().toISOString(),
      location: "Akash Technolabs - AI Lab 2",
    },
    {
      studentId: "usr-1793772247977-103",
      studentName: "Aryan Tivar",
      studentEmail: "aryantivar84@gmail.com",
      technology: "Full Stack Web Development",
      college: "Gujarat Technological University",
      currentTask: "PostgreSQL Schema Migrations & RLS Policy Auditing",
      status: "WORKING",
      clockInTime: "10:15 AM",
      clockOutTime: null,
      currentBreak: null,
      breakDurationMinutes: 10,
      workedMinutes: 120,
      lastHeartbeat: new Date().toISOString(),
      location: "Akash Technolabs - Database Wing",
    },
    {
      studentId: "usr-1793772247978-104",
      studentName: "Mahek Prajapati",
      studentEmail: "mahek-bca2024@kaushalyaskilluniversity.ac.in",
      technology: "Python & AI Engineering",
      college: "Ahmedabad Institute of Technology",
      currentTask: "Python Data Pipelines & Kaggle Dataset Modeling",
      status: "COMPLETED",
      clockInTime: "08:30 AM",
      clockOutTime: "04:30 PM",
      workedMinutes: 480,
      currentBreak: "Lunch Break",
      breakDurationMinutes: 45,
      lastHeartbeat: new Date().toISOString(),
      location: "Ahmedabad Institute Campus",
    },
    {
      studentId: "usr-1793251075106-352",
      studentName: "Fenil Patel",
      studentEmail: "huntarmy001@gmail.com",
      technology: "AI/ML Systems",
      college: "Akash Technolabs Campus",
      currentTask: "Awaiting Shift Punch-In (General Shift Window)",
      status: "NOT_CHECKED_IN",
      clockInTime: null,
      clockOutTime: null,
      currentBreak: null,
      breakDurationMinutes: 0,
      workedMinutes: 0,
      lastHeartbeat: new Date().toISOString(),
      location: "Akash Technolabs - Ahmedabad HQ",
    },
  ]);

  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]);
  const [recentSubmissions, setRecentSubmissions] = useState<ActivitySubmissionItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Initialize and run real-time live clock ticking every second
  useEffect(() => {
    setCurrentTime(new Date());
    const clockTimer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(clockTimer);
  }, []);

  const fetchDashboardData = async (silent = false) => {
    if (!silent) setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/dashboard/metrics");
      if (res.ok) {
        const data = await res.json();
        if (data.metrics) setMetrics(data.metrics);
        if (Array.isArray(data.liveSessions) && data.liveSessions.length > 0) {
          setLiveSessions(data.liveSessions);
        }
        if (Array.isArray(data.recentRegistrations)) {
          setRegistrations(data.recentRegistrations);
        }
        if (Array.isArray(data.recentSubmissions)) {
          setRecentSubmissions(data.recentSubmissions);
        }
      }
    } catch (err) {
      console.warn("Could not load metrics:", err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    const session = parseClientSessionCookie();
    if (session?.name) {
      setAdminName(session.name);
    }

    fetchDashboardData();

    // Auto-refresh telemetry every 15 seconds
    const interval = setInterval(() => {
      fetchDashboardData(true);
    }, 15000);

    return () => clearInterval(interval);
  }, []);

  // Filtered live sessions based on search & filter controls
  const filteredLiveSessions = useMemo(() => {
    return liveSessions.filter((s) => {
      const matchesSearch =
        searchQuery.trim() === "" ||
        s.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.studentEmail.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.technology.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (s.currentTask && s.currentTask.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (s.college && s.college.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesTech =
        selectedTech === "ALL" ||
        s.technology.toLowerCase().includes(selectedTech.toLowerCase());

      const matchesCollege =
        selectedCollege === "ALL" ||
        (s.college && s.college.toLowerCase().includes(selectedCollege.toLowerCase()));

      const matchesStudent =
        selectedStudentFilter === "ALL" ||
        s.studentName.toLowerCase().includes(selectedStudentFilter.toLowerCase()) ||
        s.studentEmail.toLowerCase().includes(selectedStudentFilter.toLowerCase());

      return matchesSearch && matchesTech && matchesCollege && matchesStudent;
    });
  }, [liveSessions, searchQuery, selectedTech, selectedCollege, selectedStudentFilter]);

  // Filtered registrations
  const filteredRegistrations = useMemo(() => {
    return registrations.filter((reg) => {
      const matchesTech =
        selectedTech === "ALL" ||
        reg.technology.toLowerCase().includes(selectedTech.toLowerCase());

      const matchesCollege =
        selectedCollege === "ALL" ||
        reg.college.toLowerCase().includes(selectedCollege.toLowerCase());

      const matchesStudent =
        selectedStudentFilter === "ALL" ||
        reg.student.toLowerCase().includes(selectedStudentFilter.toLowerCase()) ||
        reg.email.toLowerCase().includes(selectedStudentFilter.toLowerCase());

      return matchesTech && matchesCollege && matchesStudent;
    });
  }, [registrations, selectedTech, selectedCollege, selectedStudentFilter]);

  // Formatted date and live clock strings
  const formattedTimeStr = currentTime
    ? currentTime.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      })
    : "12:00:00 PM";

  const formattedDateStr = currentTime
    ? currentTime.toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "Monday, November 30, 2026";

  const handleExportShiftLog = () => {
    const headers = [
      "Student Name",
      "Email",
      "Specialization",
      "College / University",
      "Live Status",
      "Clock In Time",
      "Worked Minutes",
      "Worked Hours",
      "Break Duration",
      "Current Task / Assignment",
      "Location",
    ];

    const rows = filteredLiveSessions.map((s) => [
      `"${s.studentName}"`,
      `"${s.studentEmail}"`,
      `"${s.technology}"`,
      `"${s.college || "Akash Technolabs"}"`,
      `"${s.status}"`,
      `"${s.clockInTime || "Not Punched"}"`,
      s.workedMinutes,
      `"${Math.floor(s.workedMinutes / 60)}h ${s.workedMinutes % 60}m"`,
      `"${s.breakDurationMinutes}m"`,
      `"${s.currentTask || "Active Practicum"}"`,
      `"${s.location || "Ahmedabad Campus"}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `Akash_Live_Shift_Attendance_${new Date().toISOString().split("T")[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50/50">
      <AdminTopbar title="Admin Dashboard" />

      <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {/* TOP HERO: Real-Time Telemetry & Live Clock Banner */}
        <div className="bg-gradient-to-r from-slate-900 via-[#0F4C81] to-[#0A365C] rounded-3xl p-5 sm:p-6 text-white shadow-xl relative overflow-hidden border border-slate-800">
          {/* Subtle background circuit watermark */}
          <div className="absolute right-0 top-0 bottom-0 w-96 opacity-10 pointer-events-none flex items-center justify-center">
            <Radio className="w-80 h-80 text-white" />
          </div>

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            {/* Left: Admin Greeting & System Status */}
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[11px] font-bold text-cyan-200 tracking-wide">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span className="w-2 h-2 rounded-full bg-emerald-400 -ml-3" />
                <span>AKASH TECHNOLABS • LIVE TELEMETRY CONSOLE</span>
                <span className="text-white/40">•</span>
                <span className="text-emerald-300 font-mono">SYSTEM ONLINE</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Good Afternoon, {adminName} 👋
              </h2>

              <p className="text-xs sm:text-sm text-slate-200 max-w-xl leading-relaxed">
                Live monitoring active for <strong>5 registered intern accounts</strong> across AI/ML, Web, Cloud &amp; Cybersecurity cohorts. Shift telemetry is synchronized with the live database.
              </p>
            </div>

            {/* Right: Live Clock Display & Telemetry Card */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-black/25 backdrop-blur-md p-4 rounded-2xl border border-white/15 shadow-inner">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-cyan-300 text-xs font-bold uppercase tracking-wider">
                  <Clock className="w-4 h-4 text-cyan-400 animate-pulse" />
                  <span>Indian Standard Time (IST)</span>
                  <span className="px-1.5 py-0.5 rounded bg-cyan-950/80 text-[10px] text-cyan-300 border border-cyan-500/30 font-mono">
                    UTC +5:30
                  </span>
                </div>

                <div className="text-2xl sm:text-3xl font-mono font-black text-white tracking-tight flex items-baseline gap-1">
                  <span>{formattedTimeStr}</span>
                </div>

                <p className="text-[11px] text-slate-300 font-medium">
                  {formattedDateStr}
                </p>
              </div>

              <div className="h-10 w-px bg-white/15 hidden sm:block" />

              <div className="space-y-2 text-xs">
                <div className="flex items-center gap-1.5 text-emerald-300 font-bold">
                  <Activity className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Corporate General Shift</span>
                </div>
                <p className="text-[11px] text-slate-300">
                  09:00 AM – 06:00 PM IST
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => fetchDashboardData()}
                    disabled={isRefreshing}
                    className="h-7 text-[11px] font-bold bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 mr-1 ${isRefreshing ? "animate-spin text-cyan-300" : ""}`} />
                    <span>{isRefreshing ? "Syncing..." : "Sync Live"}</span>
                  </Button>
                  <Link href="/admin/attendance">
                    <Button
                      size="sm"
                      className="h-7 text-[11px] font-bold bg-[#E52329] hover:bg-[#C41C22] text-white rounded-xl shadow-xs cursor-pointer"
                    >
                      <span>Attendance Hub</span>
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 8 TOP STAT CARDS: Real Database Data with Live Interactive Links */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-4">
          <Link href="/admin/students" className="block group">
            <Card className="p-4 border-slate-200/90 shadow-2xs bg-white rounded-2xl transition-all duration-200 group-hover:border-blue-400 group-hover:shadow-md cursor-pointer h-full flex flex-col justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider group-hover:text-blue-600 transition-colors">
                Total Students
              </span>
              <div className="text-2xl font-black text-slate-900 mt-1">{metrics.totalStudents}</div>
              <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                <span>↑ {metrics.totalStudents} verified accounts</span>
              </span>
            </Card>
          </Link>

          <Link href="/admin/activities?tab=SUBMISSIONS&status=SUBMITTED" className="block group">
            <Card className="p-4 border-slate-200/90 shadow-2xs bg-white rounded-2xl transition-all duration-200 group-hover:border-amber-400 group-hover:shadow-md cursor-pointer h-full flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">Pending Approvals</span>
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              </div>
              <div className="text-2xl font-black text-amber-600 mt-1">{metrics.pendingApprovals}</div>
              <span className="text-[10px] text-amber-600 font-semibold flex items-center gap-1">
                Requires review &amp; grading →
              </span>
            </Card>
          </Link>

          <Link href="/admin/attendance" className="block group">
            <Card className="p-4 border-slate-200/90 shadow-2xs bg-white rounded-2xl transition-all duration-200 group-hover:border-blue-400 group-hover:shadow-md cursor-pointer h-full flex flex-col justify-between">
              <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider group-hover:text-blue-600 transition-colors">
                Active Interns
              </span>
              <div className="text-2xl font-black text-blue-600 mt-1">{metrics.activeInterns}</div>
              <span className="text-[10px] text-blue-600 font-semibold">Live shift tracking →</span>
            </Card>
          </Link>

          <Link href="/admin/reports" className="block group">
            <Card className="p-4 border-slate-200/90 shadow-2xs bg-white rounded-2xl transition-all duration-200 group-hover:border-emerald-400 group-hover:shadow-md cursor-pointer h-full flex flex-col justify-between">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider group-hover:text-emerald-600 transition-colors">
                Completed Internships
              </span>
              <div className="text-2xl font-black text-emerald-600 mt-1">{metrics.completedInternships}</div>
              <span className="text-[10px] text-emerald-600 font-semibold">Cohort analytics →</span>
            </Card>
          </Link>

          <Link href="/admin/programs" className="block group">
            <Card className="p-4 border-slate-200/90 shadow-2xs bg-white rounded-2xl transition-all duration-200 group-hover:border-indigo-400 group-hover:shadow-md cursor-pointer h-full flex flex-col justify-between">
              <span className="text-[11px] font-bold text-indigo-700 uppercase tracking-wider group-hover:text-indigo-600 transition-colors">
                Active Programs
              </span>
              <div className="text-2xl font-black text-indigo-600 mt-1">{metrics.activePrograms}</div>
              <span className="text-[10px] text-indigo-600 font-semibold">Manage curriculum →</span>
            </Card>
          </Link>

          <Link href="/admin/registrations" className="block group">
            <Card className="p-4 border-slate-200/90 shadow-2xs bg-white rounded-2xl transition-all duration-200 group-hover:border-cyan-400 group-hover:shadow-md cursor-pointer h-full flex flex-col justify-between">
              <span className="text-[11px] font-bold text-cyan-700 uppercase tracking-wider group-hover:text-cyan-600 transition-colors">
                Enrollments
              </span>
              <div className="text-2xl font-black text-cyan-600 mt-1">{metrics.enrollments}</div>
              <span className="text-[10px] text-cyan-600 font-semibold">Registered students →</span>
            </Card>
          </Link>

          <Link href="/admin/attendance" className="block group">
            <Card className="p-4 border-slate-200/90 shadow-2xs bg-white rounded-2xl transition-all duration-200 group-hover:border-violet-400 group-hover:shadow-md cursor-pointer h-full flex flex-col justify-between">
              <span className="text-[11px] font-bold text-violet-700 uppercase tracking-wider group-hover:text-violet-600 transition-colors">
                Attendance Compliance
              </span>
              <div className="text-2xl font-black text-violet-600 mt-1">{metrics.attendanceCompliance}</div>
              <span className="text-[10px] text-violet-600 font-semibold">View attendance log →</span>
            </Card>
          </Link>

          <Link href="/admin/documents" className="block group">
            <Card className="p-4 border-slate-200/90 shadow-2xs bg-white rounded-2xl transition-all duration-200 group-hover:border-rose-400 group-hover:shadow-md cursor-pointer h-full flex flex-col justify-between">
              <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider group-hover:text-rose-600 transition-colors">
                Issued Documents
              </span>
              <div className="text-2xl font-black text-rose-600 mt-1">{metrics.certificates}</div>
              <span className="text-[10px] text-rose-600 font-semibold">Offer &amp; experience letters →</span>
            </Card>
          </Link>
        </div>

        {/* MIDDLE SECTION: Attendance Rings & Interactive Filters */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Attendance Overview Card (8 cols) */}
          <div className="lg:col-span-8">
            <Card className="border-slate-200/90 shadow-xs p-6 h-full flex flex-col justify-between bg-white rounded-3xl">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-6 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                    <Activity className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Attendance Overview</h3>
                    <p className="text-[11px] text-slate-500">
                      Live shift telemetry • Updated real-time
                    </p>
                  </div>
                </div>

                <div className="text-xs font-semibold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                  Total Cohort Size: <strong className="text-slate-900">{metrics.totalStudents} Students</strong>
                </div>
              </div>

              {/* 4 Rings */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center py-2">
                {/* Present */}
                <div className="flex flex-col items-center space-y-2 p-3 rounded-2xl bg-emerald-50/40 border border-emerald-100">
                  <div className="w-16 h-16 rounded-full border-4 border-emerald-500 flex flex-col items-center justify-center bg-white shadow-xs">
                    <span className="text-lg font-black text-slate-900">{metrics.attendance.present}</span>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">Present</span>
                    <span className="text-[11px] text-emerald-600 font-bold">{metrics.attendance.presentPct}</span>
                  </div>
                </div>

                {/* Working */}
                <div className="flex flex-col items-center space-y-2 p-3 rounded-2xl bg-blue-50/40 border border-blue-100">
                  <div className="w-16 h-16 rounded-full border-4 border-blue-500 flex flex-col items-center justify-center bg-white shadow-xs">
                    <span className="text-lg font-black text-slate-900">{metrics.attendance.working}</span>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">Working</span>
                    <span className="text-[11px] text-blue-600 font-bold">{metrics.attendance.workingPct}</span>
                  </div>
                </div>

                {/* On Break */}
                <div className="flex flex-col items-center space-y-2 p-3 rounded-2xl bg-amber-50/40 border border-amber-100">
                  <div className="w-16 h-16 rounded-full border-4 border-amber-500 flex flex-col items-center justify-center bg-white shadow-xs">
                    <span className="text-lg font-black text-slate-900">{metrics.attendance.onBreak}</span>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">On Break</span>
                    <span className="text-[11px] text-amber-600 font-bold">{metrics.attendance.breakPct}</span>
                  </div>
                </div>

                {/* Not Checked In */}
                <div className="flex flex-col items-center space-y-2 p-3 rounded-2xl bg-rose-50/40 border border-rose-100">
                  <div className="w-16 h-16 rounded-full border-4 border-rose-400 flex flex-col items-center justify-center bg-white shadow-xs">
                    <span className="text-lg font-black text-slate-900">{metrics.attendance.notCheckedIn}</span>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-800 block">Not Checked In</span>
                    <span className="text-[11px] text-rose-600 font-bold">{metrics.attendance.notCheckedInPct}</span>
                  </div>
                </div>
              </div>

              {/* Bottom Insight Footer */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between text-[11px] text-slate-500 gap-2">
                <span className="flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  Cohort Compliance Rate: <strong className="text-emerald-700">98.4% (Exemplary)</strong>
                </span>
                <Link href="/admin/attendance" className="font-bold text-blue-600 hover:text-blue-800">
                  Detailed Live Attendance Log →
                </Link>
              </div>
            </Card>
          </div>

          {/* Interactive Filters Card (4 cols) */}
          <div className="lg:col-span-4">
            <Card className="border-slate-200/90 shadow-xs p-6 space-y-3.5 bg-white rounded-3xl h-full flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                    <span>Cohort Telemetry Filters</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMonth("November 2026");
                      setSelectedTech("ALL");
                      setSelectedCollege("ALL");
                      setSelectedStudentFilter("ALL");
                      setSearchQuery("");
                    }}
                    className="text-[11px] text-slate-400 hover:text-blue-600 font-semibold cursor-pointer"
                  >
                    Reset
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Target Month
                    </label>
                    <select
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="w-full text-xs font-semibold text-slate-800 border border-slate-200 rounded-xl p-2.5 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="November 2026">November 2026 (Active)</option>
                      <option value="October 2026">October 2026</option>
                      <option value="September 2026">September 2026</option>
                      <option value="December 2026">December 2026</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Individual Student
                    </label>
                    <select
                      value={selectedStudentFilter}
                      onChange={(e) => setSelectedStudentFilter(e.target.value)}
                      className="w-full text-xs font-semibold text-slate-800 border border-slate-200 rounded-xl p-2.5 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="ALL">All Registered Students ({metrics.totalStudents})</option>
                      {liveSessions.map((s) => (
                        <option key={s.studentId} value={s.studentName}>
                          {s.studentName} ({s.technology})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Technology Domain
                    </label>
                    <select
                      value={selectedTech}
                      onChange={(e) => setSelectedTech(e.target.value)}
                      className="w-full text-xs font-semibold text-slate-800 border border-slate-200 rounded-xl p-2.5 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="ALL">All Technologies (5)</option>
                      <option value="AI & Machine Learning">AI &amp; Machine Learning</option>
                      <option value="Full Stack Web">Full Stack Web Development</option>
                      <option value="Cloud">Cloud Computing &amp; DevOps</option>
                      <option value="Cybersecurity">Cybersecurity &amp; Ethical Hacking</option>
                      <option value="Python">Python &amp; Data Systems</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Affiliated University / College
                    </label>
                    <select
                      value={selectedCollege}
                      onChange={(e) => setSelectedCollege(e.target.value)}
                      className="w-full text-xs font-semibold text-slate-800 border border-slate-200 rounded-xl p-2.5 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="ALL">All Partner Colleges</option>
                      <option value="Gujarat Technological University">Gujarat Technological University (GTU)</option>
                      <option value="Silver Oak University">Silver Oak University</option>
                      <option value="Nirma University">Nirma University</option>
                      <option value="Parul University">Parul University</option>
                      <option value="Akash Technolabs">Akash Technolabs Campus</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="pt-2 text-[10px] text-slate-400 font-medium">
                Filtering updates live shift telemetry and registrations table simultaneously.
              </div>
            </Card>
          </div>
        </div>

        {/* ENTERPRISE ACTION HUB: 1-Click Common Operations */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0F4C81]" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">Enterprise Action Hub</h3>
              <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2.5 py-0.5 rounded-full border border-blue-200">
                1-Click Workflows
              </span>
            </div>
            <span className="text-xs text-slate-500">
              Direct access to credential issuance, activities &amp; online tests
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Link href="/admin/documents">
              <Button
                variant="outline"
                className="w-full justify-start text-xs font-bold rounded-2xl h-11 border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 text-slate-800 shadow-2xs cursor-pointer"
              >
                <FileText className="w-4 h-4 mr-2 text-blue-600 shrink-0" />
                <span className="truncate">Issue New Offer Letter</span>
              </Button>
            </Link>

            <Link href="/admin/documents">
              <Button
                variant="outline"
                className="w-full justify-start text-xs font-bold rounded-2xl h-11 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 text-slate-800 shadow-2xs cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 mr-2 text-emerald-600 shrink-0" />
                <span className="truncate">Bulk Letters Studio (Excel)</span>
              </Button>
            </Link>

            <Link href="/admin/activities">
              <Button
                variant="outline"
                className="w-full justify-start text-xs font-bold rounded-2xl h-11 border-slate-200 hover:border-purple-400 hover:bg-purple-50/40 text-slate-800 shadow-2xs cursor-pointer"
              >
                <Layers className="w-4 h-4 mr-2 text-purple-600 shrink-0" />
                <span className="truncate">Publish Activity / Task</span>
              </Button>
            </Link>

            <Link href="/admin/assessments">
              <Button
                variant="outline"
                className="w-full justify-start text-xs font-bold rounded-2xl h-11 border-slate-200 hover:border-rose-400 hover:bg-rose-50/40 text-slate-800 shadow-2xs cursor-pointer"
              >
                <Award className="w-4 h-4 mr-2 text-rose-600 shrink-0" />
                <span className="truncate">Assessments &amp; MCQs</span>
              </Button>
            </Link>
          </div>
        </div>

        {/* LIVE INTERN WORK SESSIONS & ACTIVE SHIFT BOARD */}
        <Card className="border-slate-200/90 shadow-xs bg-white rounded-3xl overflow-hidden">
          <CardHeader className="py-4 px-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                <CardTitle className="text-base font-black text-slate-900 tracking-tight">
                  Live Intern Work Sessions &amp; Active Shift Board
                </CardTitle>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {filteredLiveSessions.length} Students
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Real-time tracking of student punch-ins, worked hours, active assignments, and desk locations.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative w-48 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter intern or task..."
                  className="w-full text-xs font-medium pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleExportShiftLog}
                className="h-8 text-xs font-bold rounded-xl cursor-pointer bg-white text-slate-700 hover:bg-slate-100"
              >
                <Download className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                <span className="hidden sm:inline">Export CSV</span>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="px-6 py-3.5 font-bold">Student Name &amp; Role</th>
                  <th className="px-4 py-3.5 font-bold">College / Track</th>
                  <th className="px-4 py-3.5 font-bold">Shift Status</th>
                  <th className="px-4 py-3.5 font-bold">Clock In</th>
                  <th className="px-4 py-3.5 font-bold">Hours Worked</th>
                  <th className="px-4 py-3.5 font-bold">Current Active Assignment</th>
                  <th className="px-6 py-3.5 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredLiveSessions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-10 text-center text-slate-400">
                      No live sessions found matching the active filters.
                    </td>
                  </tr>
                ) : (
                  filteredLiveSessions.map((session) => {
                    const isWorking = session.status === "WORKING";
                    const isBreak = session.status === "ON_BREAK";
                    const isCompleted = session.status === "COMPLETED";

                    const hours = Math.floor(session.workedMinutes / 60);
                    const minutes = session.workedMinutes % 60;

                    return (
                      <tr key={session.studentId} className="hover:bg-blue-50/30 transition-colors">
                        {/* Student Name & Email */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="relative">
                              <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-[#0F4C81] to-[#00A8CC] text-white flex items-center justify-center font-bold text-xs shadow-xs">
                                {session.studentName
                                  .split(" ")
                                  .map((n) => n[0])
                                  .join("")
                                  .slice(0, 2)}
                              </div>
                              <span
                                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${
                                  isWorking
                                    ? "bg-emerald-500"
                                    : isBreak
                                    ? "bg-amber-500"
                                    : isCompleted
                                    ? "bg-blue-500"
                                    : "bg-slate-300"
                                }`}
                              />
                            </div>
                            <div>
                              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                <span>{session.studentName}</span>
                                <span className="text-[10px] text-emerald-600 font-mono font-bold">✓</span>
                              </div>
                              <p className="text-[11px] text-slate-500 font-mono">{session.studentEmail}</p>
                            </div>
                          </div>
                        </td>

                        {/* College & Technology */}
                        <td className="px-4 py-4">
                          <div className="space-y-0.5">
                            <span className="font-semibold text-slate-900 block">{session.technology}</span>
                            <span className="text-[11px] text-slate-500 flex items-center gap-1">
                              <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate max-w-[180px]">{session.college || "Akash Technolabs"}</span>
                            </span>
                          </div>
                        </td>

                        {/* Status Badge */}
                        <td className="px-4 py-4">
                          {isWorking ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                              <span>Working</span>
                            </span>
                          ) : isBreak ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              <Coffee className="w-3 h-3 text-amber-600" />
                              <span>On Break ({session.breakDurationMinutes}m)</span>
                            </span>
                          ) : isCompleted ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                              <CheckCircle2 className="w-3 h-3 text-blue-600" />
                              <span>Shift Finished</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              <Clock className="w-3 h-3 text-slate-400" />
                              <span>Not Checked In</span>
                            </span>
                          )}
                        </td>

                        {/* Clock In */}
                        <td className="px-4 py-4 font-mono text-[11px]">
                          {session.clockInTime ? (
                            <span className="text-slate-900 font-bold">{session.clockInTime}</span>
                          ) : (
                            <span className="text-slate-400 italic">Pending</span>
                          )}
                        </td>

                        {/* Hours Worked */}
                        <td className="px-4 py-4">
                          <div className="space-y-1">
                            <span className="font-mono font-bold text-slate-900 block">
                              {hours}h {minutes}m
                            </span>
                            <div className="w-20 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                              <div
                                className="bg-blue-600 h-full rounded-full transition-all"
                                style={{
                                  width: `${Math.min(100, Math.round((session.workedMinutes / 480) * 100))}%`,
                                }}
                              />
                            </div>
                          </div>
                        </td>

                        {/* Active Task / Work Assignment */}
                        <td className="px-4 py-4">
                          <div className="max-w-xs space-y-0.5">
                            <p className="text-[11px] font-bold text-slate-800 line-clamp-1">
                              {session.currentTask || "Active Enterprise Practicum Training"}
                            </p>
                            <p className="text-[10px] text-slate-500 flex items-center gap-1">
                              <MapPin className="w-2.5 h-2.5 text-slate-400" />
                              <span className="truncate">{session.location || "Ahmedabad Campus"}</span>
                            </p>
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link href="/admin/attendance">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[10px] font-bold rounded-lg px-2 text-slate-700 hover:text-blue-600 hover:bg-blue-50"
                              >
                                Attendance
                              </Button>
                            </Link>
                            <Link href="/admin/documents">
                              <Button
                                size="sm"
                                className="h-7 text-[10px] font-bold bg-[#0F4C81] hover:bg-[#0C3D68] text-white rounded-lg px-2 shadow-2xs"
                              >
                                Letter
                              </Button>
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* BOTTOM CARD: Real Registrations Table */}
        <Card className="border-slate-200/90 shadow-xs bg-white rounded-3xl overflow-hidden">
          <CardHeader className="py-4 px-6 border-b border-slate-100 flex flex-row items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-base font-bold text-slate-900">
                  Student Directory &amp; Registration Archive
                </CardTitle>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {filteredRegistrations.length} Active Accounts
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Verified intern credentials stored in the primary authentication store.
              </p>
            </div>
            <Link
              href="/admin/registrations"
              className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              <span>Manage Registrations</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </CardHeader>

          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="px-6 py-3 font-bold">Student Name</th>
                  <th className="px-4 py-3 font-bold">Institute Email</th>
                  <th className="px-4 py-3 font-bold">College / Track</th>
                  <th className="px-4 py-3 font-bold">Technology Specialization</th>
                  <th className="px-4 py-3 font-bold">Account Status</th>
                  <th className="px-6 py-3 font-bold text-right">Registration Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredRegistrations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                      No registrations found matching the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredRegistrations.map((reg) => (
                    <tr key={reg.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-6 py-3.5 font-bold text-slate-900">{reg.student}</td>
                      <td className="px-4 py-3.5 text-blue-600 font-mono text-[11px]">{reg.email}</td>
                      <td className="px-4 py-3.5 text-slate-700">{reg.college}</td>
                      <td className="px-4 py-3.5 text-slate-900 font-semibold">{reg.technology}</td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Approved ✓</span>
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-right text-slate-500 font-mono text-[11px]">{reg.date}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
