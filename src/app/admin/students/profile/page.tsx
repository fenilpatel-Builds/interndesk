"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AdminTopbar } from "@/components/admin/topbar";
import { Student360View } from "@/components/admin/student-360-view";
import { Card } from "@/components/ui/card";

function StudentProfileContent() {
  const searchParams = useSearchParams();
  const email = searchParams.get("email") || "";
  const id = searchParams.get("id") || "";
  const name = searchParams.get("name") || "";

  return <Student360View email={email} id={id} name={name} />;
}

export default function AdminStudentProfilePage() {
  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50">
      <AdminTopbar title="Student Full Profile" />
      <main className="flex-1 overflow-y-auto p-6">
        <Suspense
          fallback={
            <div className="space-y-6 animate-pulse">
              <div className="h-9 w-40 bg-white border border-slate-200 rounded-xl" />
              <Card className="border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-white">
                <div className="bg-gradient-to-r from-[#0F4C81] via-[#123d66] to-slate-900 p-6 flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-white/20 shrink-0" />
                  <div className="space-y-2.5 flex-1">
                    <div className="h-6 w-52 bg-white/25 rounded-lg" />
                    <div className="h-3.5 w-80 max-w-full bg-white/15 rounded-md" />
                  </div>
                </div>
                <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-slate-100">
                  <div className="h-16 rounded-xl bg-slate-100" />
                  <div className="h-16 rounded-xl bg-slate-100" />
                  <div className="h-16 rounded-xl bg-slate-100" />
                </div>
              </Card>
            </div>
          }
        >
          <StudentProfileContent />
        </Suspense>
      </main>
    </div>
  );
}
