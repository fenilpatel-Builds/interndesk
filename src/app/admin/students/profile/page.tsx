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
            <div className="space-y-4 animate-pulse">
              <div className="h-9 w-40 bg-white border border-slate-200 rounded-xl" />
              <Card className="border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-white">
                <div className="bg-gradient-to-r from-[#0F4C81] via-[#123d66] to-slate-900 p-5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4 flex-1">
                    <div className="w-14 h-14 rounded-2xl bg-white/20 shrink-0" />
                    <div className="space-y-2 flex-1">
                      <div className="h-5 w-48 bg-white/25 rounded-lg" />
                      <div className="h-3.5 w-72 max-w-full bg-white/15 rounded-md" />
                    </div>
                  </div>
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
